# Super Admin Pages Bundle

This branch is prepared for the Super Admin pages from the provided zip.

## Files to replace (from zip)

- `src/pages/SuperAdminPage.tsx` (main page - 106KB, full redesign with Restaurants, Plans & Ads, Payments)
- `src/components/layout/StaffShell.tsx`
- `src/App.tsx` (routes already mostly match)
- `src/services/firestoreService.ts`
- `src/types/models.ts`
- `src/index.css`
- shared components, contexts, lib files as needed

## Already added on main / this branch
- `src/components/shared/UiPrimitives.tsx`
- `src/services/seedService.ts` (with FREE_PLAN_TEMPLATE and DEMO_PLANS)

## How to complete
1. Download the original zip or use the extracted files from the conversation artifacts.
2. Replace the large files (especially SuperAdminPage.tsx and firestoreService.ts) via GitHub web UI or local git.
3. Merge this branch to main after testing.

The new SuperAdminPage includes:
- Restaurants directory & KPIs
- Restaurant / Branch detail & Feature overrides
- Plans & Brand Ads monetization
- Payments & Platform Activity Log
- Modals for Add Restaurant, Edit Plan, Brand Ad, Renew Payment, etc.
