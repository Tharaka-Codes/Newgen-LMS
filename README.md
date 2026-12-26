# Newgen LMS v1.2.0

## Deployment checks

- Use a MongoDB replica set or Atlas with transaction support. Standalone MongoDB cannot commit staff access, attendance or assessment writes. Configure the actual replica set name in the connection URI.
- Set APP_URL to the exact public HTTPS origin. Verify the proxy forwards the browser origin and replaces untrusted client IP headers. Keep secrets outside git.
- Before rollout, restore a backup into staging. Check that each student has an active center assignment. Check historical subject grades, test start times and published results. Existing tests retain their stored instants. Earlier versions used 09:00 UTC by default.
- Verify branch scope, assignment and revocation with separate accounts. Save and publish a disposable assessment in staging. A second publication and edits after publication must fail. Do not seed a live database.
- Run npm run lint, npm run typecheck, npm test and npm run build. Check production logs, alerting and rollback before directing live traffic.

This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
