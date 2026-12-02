import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { Request, Response } from 'express';
import { env } from '../config/env.ts';
import { AuthenticatedRequest } from '../middleware/auth.ts';
import { User } from '../models/User.ts';
import { recordAuditLog } from '../services/auditService.ts';
import { signEngineerToken } from '../utilities/crypto.ts';
import {
  bootstrapSchema,
  createEngineerSchema,
  loginSchema,
  updatePasswordSchema,
  updateProfileSchema,
} from '../utilities/validation.ts';

function safePasscodeEqual(provided: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(provided).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export async function getAuthStatus(_req: Request, res: Response): Promise<void> {
  const count = await User.countDocuments();
  res.json({
    needsBootstrap: count === 0,
    requiresPasscodeOnBootstrap: Boolean(env.adminPasscode),
    canRecoverWithPasscode: Boolean(env.adminPasscode),
  });
}

export async function passcodeClaim(req: Request, res: Response): Promise<void> {
  if (!env.adminPasscode) {
    res.status(403).json({
      error: 'Organization passcode recovery is disabled because ADMIN_SUPPORT_PASSCODE is not configured.',
    });
    return;
  }

  const parsed = bootstrapSchema.parse(req.body);
  if (!parsed.adminPasscode || !safePasscodeEqual(parsed.adminPasscode, env.adminPasscode)) {
    res.status(403).json({
      error: 'Invalid organization setup passcode.',
    });
    return;
  }

  const passwordHash = await bcrypt.hash(parsed.password, 12);
  let user = await User.findOne({ email: parsed.email });

  if (user) {
    user.name = parsed.name;
    user.title = parsed.title || user.title || 'Lead Support Engineer';
    user.passwordHash = passwordHash;
    user.role = 'admin';
    user.isActive = true;
    user.lastLoginAt = new Date();
    await user.save();
  } else {
    user = await User.create({
      name: parsed.name,
      email: parsed.email,
      passwordHash,
      role: 'admin',
      title: parsed.title || 'Lead Support Engineer',
      lastLoginAt: new Date(),
    });
  }

  const token = signEngineerToken({
    userId: user._id.toString(),
    email: user.email,
    role: user.role,
    name: user.name,
  });

  await recordAuditLog({
    actorUserId: user._id,
    actorName: user.name,
    actorRole: user.role,
    action: 'USER_BOOTSTRAPPED',
    details: `Administrator account claimed/updated via organization passcode (${user.email}).`,
    ipAddress: req.ip,
  });

  res.status(200).json({
    token,
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      title: user.title,
      avatarUrl: user.avatarUrl,
    },
  });
}

export async function bootstrapFirstEngineer(req: Request, res: Response): Promise<void> {
  const parsed = bootstrapSchema.parse(req.body);
  const existingCount = await User.countDocuments();
  if (existingCount > 0) {
    res.status(403).json({
      error: 'Support organization is already initialized. Please sign in with your credentials.',
    });
    return;
  }

  if (env.adminPasscode) {
    if (!parsed.adminPasscode || !safePasscodeEqual(parsed.adminPasscode, env.adminPasscode)) {
      res.status(403).json({
        error: 'Invalid organization setup passcode.',
      });
      return;
    }
  }

  const passwordHash = await bcrypt.hash(parsed.password, 12);

  try {
    const user = await User.create({
      name: parsed.name,
      email: parsed.email,
      passwordHash,
      role: 'admin',
      title: parsed.title || 'Lead Support Engineer',
      lastLoginAt: new Date(),
    });

    const token = signEngineerToken({
      userId: user._id.toString(),
      email: user.email,
      role: user.role,
      name: user.name,
    });

    await recordAuditLog({
      actorUserId: user._id,
      actorName: user.name,
      actorRole: user.role,
      action: 'USER_BOOTSTRAPPED',
      details: `Initial administrator account provisioned (${user.email}).`,
      ipAddress: req.ip,
    });

    res.status(201).json({
      token,
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
        title: user.title,
        avatarUrl: user.avatarUrl,
      },
    });
  } catch (err: unknown) {
    if (typeof err === 'object' && err !== null && 'code' in err && (err as { code?: number }).code === 11000) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    throw err;
  }
}

export async function login(req: Request, res: Response): Promise<void> {
  const parsed = loginSchema.parse(req.body);
  const user = await User.findOne({ email: parsed.email }).select('+passwordHash');

  if (!user || !user.isActive) {
    res.status(401).json({ error: 'Invalid email address or password.' });
    return;
  }

  const isValid = await bcrypt.compare(parsed.password, user.passwordHash);
  if (!isValid) {
    res.status(401).json({ error: 'Invalid email address or password.' });
    return;
  }

  user.lastLoginAt = new Date();
  await user.save();

  const token = signEngineerToken({
    userId: user._id.toString(),
    email: user.email,
    role: user.role,
    name: user.name,
  });

  await recordAuditLog({
    actorUserId: user._id,
    actorName: user.name,
    actorRole: user.role,
    action: 'USER_LOGIN',
    details: 'Support engineer signed in.',
    ipAddress: req.ip,
  });

  res.json({
    token,
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      title: user.title,
      avatarUrl: user.avatarUrl,
    },
  });
}

export async function getMe(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = await User.findById(req.engineer!.id);
  if (!user) {
    res.status(404).json({ error: 'Engineer profile not found' });
    return;
  }
  res.json({
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      title: user.title,
      avatarUrl: user.avatarUrl,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
    },
  });
}

export async function updateProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
  const parsed = updateProfileSchema.parse(req.body);
  const user = await User.findByIdAndUpdate(
    req.engineer!.id,
    { $set: { name: parsed.name, title: parsed.title } },
    { new: true }
  );

  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  res.json({
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      title: user.title,
      avatarUrl: user.avatarUrl,
    },
  });
}

export async function updatePassword(req: AuthenticatedRequest, res: Response): Promise<void> {
  const parsed = updatePasswordSchema.parse(req.body);
  const user = await User.findById(req.engineer!.id).select('+passwordHash');
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const matches = await bcrypt.compare(parsed.currentPassword, user.passwordHash);
  if (!matches) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }

  user.passwordHash = await bcrypt.hash(parsed.newPassword, 12);
  await user.save();

  await recordAuditLog({
    actorUserId: user._id,
    actorName: user.name,
    actorRole: user.role,
    action: 'PASSWORD_UPDATED',
    details: 'Engineer updated account password.',
    ipAddress: req.ip,
  });

  res.json({ message: 'Password updated successfully.' });
}

export async function listEngineers(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const users = await User.find().sort({ createdAt: -1 });
  res.json({
    engineers: users.map((u) => ({
      id: u._id.toString(),
      name: u.name,
      email: u.email,
      role: u.role,
      title: u.title,
      isActive: u.isActive,
      lastLoginAt: u.lastLoginAt,
      createdAt: u.createdAt,
    })),
  });
}

export async function createEngineer(req: AuthenticatedRequest, res: Response): Promise<void> {
  const parsed = createEngineerSchema.parse(req.body);
  const existing = await User.exists({ email: parsed.email });
  if (existing) {
    res.status(409).json({ error: 'An engineer with this email already exists.' });
    return;
  }

  const passwordHash = await bcrypt.hash(parsed.password, 12);
  const user = await User.create({
    name: parsed.name,
    email: parsed.email,
    passwordHash,
    role: parsed.role,
    title: parsed.title || 'Support Engineer',
  });

  await recordAuditLog({
    actorUserId: req.engineer!.id,
    actorName: req.engineer!.name,
    actorRole: req.engineer!.role,
    action: 'USER_CREATED',
    details: `Provisioned ${user.role} account for ${user.email}.`,
    ipAddress: req.ip,
  });

  res.status(201).json({
    engineer: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      title: user.title,
      isActive: user.isActive,
      createdAt: user.createdAt,
    },
  });
}
