# OrderWala — Multi-Tenant Restaurant SaaS

Built by Ranjha Farhan

A production-style, realtime multi-tenant restaurant SaaS built with React, TypeScript, Tailwind CSS, Firebase Authentication, and Cloud Firestore (`onSnapshot` listeners + hardened security rules).

## Color Palette & Roles

| Color | Hex | Role |
| :--- | :--- | :--- |
| **Cream** | `#F3E8CC` | Page background (`#FAF4E2` for cards & paper receipts) |
| **Forest Green** | `#19532B` | Primary buttons, logo circle, active tab underlines, dark-mode base (`#0F2C19`) |
| **Sunshine** | `#FFCA26` | Sparingly used highlight (max once per screen): featured house favourite, active tracker step, peak chart bar, kitchen-note left border |
| **Crisp Carrot** | `#F86015` | Secondary accent for large prices, hover states, and key metrics |
| **Kiwi** | `#9ABC04` | Success, ready, available, and paid states (always paired with Forest Green text) |
| **Tomato Burst** | `#D42518` | Urgent, late, paused, failed, and destructive states only |

## Firebase Setup & Environment Configuration

1. Firebase configuration is read from `firebase-applet-config.json` and can be overridden via environment variables in `.env`:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
   - `VITE_FIREBASE_DATABASE_ID`
2. In **Firebase Console -> Authentication -> Sign-in method**, enable:
   - **Google** (for Platform Super Admin)
   - **Email/Password** (for Owner, Kitchen, and Waiter staff accounts)
   - **Anonymous** (for frictionless Customer QR table sessions)
3. Deploy Firestore rules (`firestore.rules`) and validate with ESLint:
   ```bash
   npx eslint firestore.rules
   ```
4. Sign in at `/login` with Google (`fazianali793@gmail.com`) or click **Seed Demo Restaurants & Create Staff Accounts** in the Dev & Demo Login Helper to populate demo branches (`Gulberg`, `DHA`, `Clifton`, `F-7`), 12 tables (`T01`–`T12`), bilingual English/Urdu menu items, plans, and sample orders.

## Routes & Roles

- `/m/:restaurantSlug/:tableLabel` — Customer mobile-first QR menu (English / اردو RTL)
- `/m/:restaurantSlug/:tableLabel/order/:orderId` — Live order tracker, service calls & post-meal rating
- `/login` — Staff & Owner sign-in + password reset
- `/kitchen` — Realtime 3-column Kitchen Display (`kitchen`, `owner`, `super_admin`)
- `/waiter` — Realtime Waiter floor grid, service requests & billing (`waiter`, `owner`, `super_admin`)
- `/admin` — Owner dashboard, Menu CRUD, Tables & QR A4 sheet, Staff, Reports, Settings (`owner`, `super_admin`)
- `/super-admin` — Multi-tenant platform console, Plans (`Pro Rs 9,999/mo`, `Basic Rs 4,999/mo`), Billing (`super_admin`)
