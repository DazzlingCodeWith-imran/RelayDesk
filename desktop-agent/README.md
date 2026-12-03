# RelayDesk Desktop Agent

Lightweight Electron companion client that enables **full remote mouse & keyboard control** (for desktop apps like Tally, Excel, ERP, or system settings) during a RelayDesk support session.

## Run Locally or Build `.exe` / `.dmg`

1. Open a terminal inside this `desktop-agent` folder:
   ```bash
   npm install
   ```

2. **Run directly in development mode**:
   ```bash
   npm start
   ```

3. **Build a Windows `.exe` installer / portable executable**:
   ```bash
   npm run build:win
   ```
   The installer and portable `.exe` will be generated inside `desktop-agent/dist/`.

4. **Build a macOS `.dmg` installer** (on macOS, grant Accessibility + Screen Recording permissions when prompted):
   ```bash
   npm run build:mac
   ```

## Security & Consent

- Remote mouse and keyboard control is **always OFF by default**.
- When a support engineer clicks **Request Remote Control**, you must explicitly click **Allow Remote Control**.
- Press **Ctrl+Shift+X** (or click **Revoke Control**) at any time to immediately disable remote input.
