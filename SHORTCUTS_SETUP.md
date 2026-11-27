# WallTe — iPhone Apple Shortcuts & Apple Pay Automation Setup

Automatically log your **Apple Pay** and **MAE** card tap payments straight into **WallTe** in seconds—no manual typing required.

---

## 1. Prerequisites

1. **WallTe is reachable over HTTPS from your iPhone:**
   - **Option A (Recommended for daily use):** Deploy WallTe to Vercel / Railway / Render / Fly.io (swapping SQLite to PostgreSQL/Supabase in `prisma/schema.prisma`), e.g. `https://wallte.yourdomain.com`.
   - **Option B (Testing locally on your PC):** Expose `http://localhost:3000` temporarily with Cloudflare Tunnel (`npx cloudflared tunnel --url http://localhost:3000`) or Tailscale Funnel, and use the generated `https://...` URL.
2. **Copy your personal `x-api-key`:**
   - Sign in to WallTe, open the **Settings** tab, and copy your personal API key under **iPhone Shortcuts Webhook** (each user gets their own unique key, and you can regenerate it anytime).
   - *(Optional legacy mode: the server-level `WEBHOOK_API_KEY` in `.env` also works and accepts an optional `"userEmail"` field in JSON.)*

---

## 2. Webhook Specification

- **Method:** `POST`
- **URL:** `https://<your-wallte-domain>/api/webhook/transaction`
- **Headers:**
  - `Content-Type`: `application/json`
  - `x-api-key`: `<YOUR_WEBHOOK_API_KEY>`
- **Request Body (JSON):**
  ```json
  {
    "amount": 12.50,
    "merchant": "Zus Coffee",
    "type": "EXPENSE",
    "accountName": "MAE",
    "note": "Auto-logged via Apple Pay"
  }
  ```

### Supported Smart Behaviors
- **Currency-safe Amount:** Accepts either a plain number (`12.50`) or formatted text from Apple Wallet (`"RM 12.50"` or `"MYR 12.50"`).
- **Default Account:** If `accountName` is omitted, WallTe automatically uses **`MAE`**.
- **Malaysian Auto-Categorizer:** Automatically categorizes common merchants on the backend:
  - `Zus`, `Mamak`, `KFC`, `Foodpanda`, `Tealive`, `Chagee`, `McDonald` → **Food & Drinks**
  - `Grab`, `Shell`, `Petronas`, `Setel`, `Toll`, `Parking`, `RapidKL` → **Transport**
  - `Jaya Grocer`, `Lotus`, `99 Speedmart`, `AEON`, `Mydin` → **Groceries**
  - `TNB`, `Unifi`, `Maxis`, `Celcom`, `Netflix`, `Spotify` → **Bills & Utilities**
  - `Shopee`, `Lazada`, `Uniqlo`, `MR DIY`, `Watsons` → **Shopping**
  - Anything unmatched defaults to **Uncategorized** (you can customize keywords anytime in **Settings → Categories & Auto-Tagging**).

---

## 3. Step-by-Step: Apple Pay Automation on iPhone (iOS 17+)

1. Open the **Shortcuts** app on your iPhone.
2. Tap the **Automation** tab at the bottom.
3. Tap **+** (top right) to create a new Personal Automation.
4. Scroll down and select **Transaction** (Wallet / Apple Pay trigger).
5. Configure the trigger:
   - **Cards:** Select your **MAE Visa / Maybank** card (or **All Cards**).
   - **Categories / Merchants:** Leave as **Any**.
   - Select **Run Immediately** (so it logs silently in the background without asking for confirmation).
   - Optionally enable **Notify When Run** while testing.
6. Tap **Next**, then tap **New Blank Automation**.
7. Add action: search for and select **Get Contents of URL**.
8. Tap the **URL** field and enter:
   ```text
   https://<your-wallte-domain>/api/webhook/transaction
   ```
9. Tap the arrow (**>**) next to the URL to expand advanced options:
   - **Method:** `POST`
   - **Headers:** Tap **Add new header** twice:
     - Key: `x-api-key` | Value: `<YOUR_WEBHOOK_API_KEY>`
     - Key: `Content-Type` | Value: `application/json`
   - **Request Body:** Select **JSON**
   - Add these fields under **Request Body**:
     | Key | Type | Value |
     | :--- | :--- | :--- |
     | `amount` | Text *(or Number)* | Tap **Shortcut Input** → choose **Amount** |
     | `merchant` | Text | Tap **Shortcut Input** → choose **Merchant** |
     | `type` | Text | `EXPENSE` |
     | `accountName` | Text | `MAE` *(or tap Shortcut Input → **Card or Pass** if your account names match)* |
     | `note` | Text | `Auto-logged via Apple Pay` |
10. *(Optional Confirmation Notification)* Add a second action: **Show Notification**:
    - Text: `WallTe logged RM [Amount] at [Merchant]`
11. Tap **Done**!

The next time you tap your iPhone at Zus Coffee, Petronas, or Jaya Grocer, WallTe will automatically categorize the expense, deduct it from your `MAE` balance, and update **Spent Today** on your Dashboard.

---

## 4. Bonus: Quick Manual "Log MAE / DuitNow QR" Shortcut (Back Tap / Action Button)

For Malaysian **DuitNow QR** payments via the MAE app (which don't go through Apple Pay):

1. Open **Shortcuts** → **Shortcuts** tab → tap **+**.
2. Name it **Log to WallTe**.
3. Add actions:
   - **Ask for Input** (Number) — Prompt: `Amount (RM)?`
   - **Ask for Input** (Text) — Prompt: `Merchant / Title?`
   - **Choose from Menu** — Prompt: `Type?` with items `EXPENSE` and `INCOME` (or hardcode `EXPENSE` for speed).
   - **Get Contents of URL** → `POST https://<your-wallte-domain>/api/webhook/transaction` with `x-api-key` header and JSON body mapped to your inputs (`accountName`: `MAE`, `note`: `DuitNow QR`).
4. Bind **Log to WallTe** to your iPhone **Action Button**, **Lock Screen widget**, or **Back Tap** (`Settings → Accessibility → Touch → Back Tap`).

---

## 5. Test the Webhook via cURL

Before testing on iPhone, verify your endpoint from a terminal:

```bash
curl -X POST http://localhost:3000/api/webhook/transaction \
  -H "Content-Type: application/json" \
  -H "x-api-key: wallte-secret-key-change-me-2026" \
  -d '{
    "amount": 12.50,
    "merchant": "Zus Coffee",
    "type": "EXPENSE",
    "accountName": "MAE",
    "note": "Auto-logged via Apple Pay"
  }'
```

Expected response (`201 Created`):
```json
{
  "success": true,
  "transaction": { ... },
  "matchedCategory": "Food & Drinks",
  "account": {
    "id": "...",
    "name": "MAE",
    "balance": 2438.3
  }
}
```

---

## 6. Install WallTe as an iPhone App (PWA)

1. Open your WallTe URL in **Safari** on iPhone.
2. Tap the **Share** button (square with upward arrow).
3. Scroll down and tap **Add to Home Screen**.
4. Tap **Add** — WallTe will launch full-screen with its own icon and native safe-area bottom navigation!
