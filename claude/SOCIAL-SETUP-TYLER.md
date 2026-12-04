# Social Media Setup — For Tyler

Last updated: Sprint 21.36.

Goal: let Sublime Design NV auto-post finished photos to Instagram,
Facebook, Pinterest, and (future) YouTube directly from the admin.

This is the step-by-step for getting each platform connected. Every
credential you create goes into Vercel as an environment variable —
once it's in, the admin Settings → Social Accounts page flips from
"Set up" to "Connected" automatically.

---

## 0. Before anything

- You need a **Google Chrome window logged into the business accounts**,
  not personal.
- Business accounts you'll need, or need to create:
  - Facebook Page for Sublime Design NV (not a personal profile)
  - Instagram Business Account linked to that Facebook Page
  - Pinterest Business Account
  - YouTube Brand Channel (optional, posting path not yet built)

If any of these don't exist yet, create them first using a
`tyler@sublimedesignnv.com` Google account. Never attach these to a
personal email — if you ever leave the business, we lose access.

---

## 1. Instagram + Facebook (one Meta setup for both)

Meta ties Instagram Business and Facebook Pages together — one app
and one access token powers both.

### Create a Meta App

1. Go to https://developers.facebook.com/apps
2. "Create App" → Type: **Business** → App name: `Sublime Design NV`
3. In the app dashboard, add two products: **Instagram Graph API** and
   **Facebook Login for Business**
4. On the left sidebar: **App settings → Basic**. Copy:
   - **App ID** → will be `FACEBOOK_APP_ID`
   - **App Secret** → will be `FACEBOOK_APP_SECRET`

### Connect the Facebook Page

1. Go to **Facebook Login for Business → Settings**
2. Add your Facebook Page to "Linked assets"
3. Under **Graph API Explorer** (https://developers.facebook.com/tools/explorer):
   - Pick the app you just created
   - Add these permissions: `pages_show_list`, `pages_read_engagement`,
     `pages_manage_posts`, `instagram_basic`, `instagram_content_publish`,
     `business_management`
   - Generate User Access Token → convert to Page Access Token
   - Exchange for a long-lived token (60-day) via:
     `https://graph.facebook.com/v19.0/oauth/access_token?grant_type=fb_exchange_token&client_id=<APP_ID>&client_secret=<APP_SECRET>&fb_exchange_token=<SHORT_TOKEN>`
   - For a never-expiring Page token, fetch
     `/{page-id}?fields=access_token&access_token=<LONG_LIVED_USER_TOKEN>`
   - The returned `access_token` → `FACEBOOK_PAGE_ACCESS_TOKEN`
4. Grab the **Facebook Page ID** from the Page's About tab → `FACEBOOK_PAGE_ID`
5. Grab the **Instagram Business Account ID**:
   - In Graph API Explorer: `/{page-id}?fields=instagram_business_account`
   - That returns the IG account ID → `INSTAGRAM_ACCOUNT_ID`

### Put into Vercel

Open the Vercel project → Settings → Environment Variables. Add:

```
FACEBOOK_APP_ID=<app id>
FACEBOOK_APP_SECRET=<app secret>
FACEBOOK_PAGE_ID=<page id>
FACEBOOK_PAGE_ACCESS_TOKEN=<long-lived page token>
INSTAGRAM_ACCOUNT_ID=<ig business account id>
```

Set each to **Production, Preview, Development** so previews work too.
Redeploy once.

### Verify

Go to https://www.sublimedesignnv.com/admin/settings → **Social Accounts** tab.
Instagram and Facebook should flip to **Connected ✓**.

---

## 2. Pinterest

1. Go to https://developers.pinterest.com/apps/
2. Create a new app under the business Pinterest account
3. Copy the **App ID** → `PINTEREST_APP_ID`
4. Copy the **App Secret** → `PINTEREST_APP_SECRET`
5. Add these to Vercel env vars, same as above
6. Redeploy
7. Go to https://www.sublimedesignnv.com/admin/social/pinterest and
   click **Connect Pinterest** to run the OAuth flow. This stores the
   per-account token in the `SocialAccount` table.
8. Create your boards in Pinterest (Floating Shelves, Barn Doors,
   etc.) and refresh the board list in that page.

---

## 3. YouTube (posting path NOT yet built)

The env vars are reserved but the actual upload code is not written
yet. Save these for when we add the YouTube Shorts integration:

```
YOUTUBE_CLIENT_ID=<oauth client id>
YOUTUBE_CLIENT_SECRET=<oauth client secret>
```

Creating them anyway is fine — they're inert until the upload path ships.

---

## Troubleshooting

- **Settings page still shows ❌ after redeploy:** Hard-refresh the
  admin settings page. Env vars are only read at server start.
- **Posts fail with "Permission denied":** The Page Access Token
  expired or the IG/FB account isn't a Business account. Re-run the
  Graph API Explorer step to get a fresh long-lived token.
- **Instagram container error "Media type not supported":** Only still
  images (JPG/PNG) and MP4 videos post from here. Not HEIC — Cloudinary
  auto-converts HEIC on upload, so this only trips if you bypass the
  admin uploader.
- **"Invalid OAuth 2.0 Access Token":** Long-lived Page tokens from
  Meta don't actually expire BUT can be revoked if the app's review
  status changes. Re-run the token exchange when that happens.
