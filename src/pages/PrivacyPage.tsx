import React from 'react';
import { Link } from 'react-router-dom';
import { PublicShell, usePublicLanguage } from '../components/layout/PublicShell';
import { PUBLIC_ROUTES } from '../lib/routes';

export const PrivacyPage: React.FC = () => {
  const [lang, toggleLang] = usePublicLanguage();
  const isUr = lang === 'ur';

  return (
    <PublicShell lang={lang} onToggleLang={toggleLang}>
      <article className="container-staff py-10 md:py-14 max-w-3xl space-y-8">
        <header className="space-y-2 pb-6 border-b border-dashed border-hairline">
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-ink">
            {isUr ? 'پرائیویسی پالیسی' : 'Privacy Policy'}
          </h1>
          <p className="text-xs text-muted">
            {isUr ? 'آخری بار اپ ڈیٹ: 26 نومبر 2026' : 'Last updated: November 26, 2026'}
          </p>
        </header>

        {isUr ? (
          <div className="space-y-6 text-sm text-ink leading-relaxed">
            <section className="space-y-2">
              <h2 className="font-display text-xl font-semibold">1. ہم کون سی معلومات اکٹھی کرتے ہیں</h2>
              <p className="text-muted">
                آرڈر والا ریسٹورنٹ سروس فراہم کرنے کے لیے صرف ضروری معلومات اکٹھی کرتا ہے:
                ریسٹورنٹ مالکان اور اسٹاف اکاؤنٹس کا نام، ای میل اور کردار (Owner، Kitchen، Waiter، Cashier)،
                اور مہمانوں کی جانب سے کیو آر مینو پر دیے جانے والے آرڈرز (منتخب ڈشز، میز کا نمبر، کچن نوٹس اور ادائیگی کی تفصیل)۔
                کیو آر مینو استعمال کرنے والے مہمانوں کے لیے گمنام سیشن (Anonymous Session) بنایا جاتا ہے تاکہ آرڈر ان کی میز سے منسلک رہے۔
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-xl font-semibold">2. فائر بیس (Firebase) بطور ڈیٹا پروسیسر</h2>
              <p className="text-muted">
                ہم تصدیق (Authentication) اور لائیو ڈیٹا اسٹوریج (Cloud Firestore) کے لیے گوگل فائر بیس استعمال کرتے ہیں۔
                آپ کا ریسٹورنٹ ڈیٹا اور سیشن ریکارڈز فائر بیس کے محفوظ سرورز پر پراسیس اور محفوظ کیے جاتے ہیں۔
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-xl font-semibold">3. کوکیز اور لوکل اسٹوریج</h2>
              <p className="text-muted">
                ہم ضروری براؤزر اسٹوریج (Cookies / Local Storage) استعمال کرتے ہیں تاکہ آپ کا کارٹ، منتخب زبان (انگریزی/اردو)،
                تھیم (لائٹ/ڈارک) اور اسٹاف لاگ ان سیشن محفوظ رہے۔
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-xl font-semibold">4. فریقِ ثالث اشتہارات (Google AdSense)</h2>
              <p className="text-muted">
                فری (اشتہارات پر مبنی) پلان استعمال کرنے والے ریسٹورنٹس کے کسٹمر مینو اور آرڈر اسٹیٹس صفحات پر گوگل ایڈسینس
                (Google AdSense) اشتہارات دکھائے جا سکتے ہیں۔ گوگل ایڈسینس صارفین کے اس ویب سائٹ یا دیگر ویب سائٹس کے گزشتہ
                دوروں کی بنیاد پر اشتہارات دکھانے کے لیے کوکیز استعمال کرتا ہے۔
              </p>
              <p className="text-muted">
                صارفین{' '}
                <a
                  href="https://adssettings.google.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-forest dark:text-kiwi underline underline-offset-4"
                >
                  Google Ads Settings
                </a>{' '}
                پر جا کر ذاتی نوعیت کے اشتہارات بند (Opt Out) کر سکتے ہیں۔ گوگل کی پارٹنر سائٹس پالیسی یہاں دیکھیں:{' '}
                <a
                  href="https://policies.google.com/technologies/partner-sites"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-forest dark:text-kiwi underline underline-offset-4"
                >
                  https://policies.google.com/technologies/partner-sites
                </a>
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-xl font-semibold">5. رابطہ کریں</h2>
              <p className="text-muted">
                اس پرائیویسی پالیسی یا اپنے ڈیٹا سے متعلق کسی بھی سوال کے لیے{' '}
                <a
                  href="mailto:fazianali793@gmail.com"
                  className="text-forest dark:text-kiwi underline underline-offset-4"
                >
                  fazianali793@gmail.com
                </a>{' '}
                پر ای میل کریں یا{' '}
                <Link to={PUBLIC_ROUTES.contact} className="text-forest dark:text-kiwi underline underline-offset-4">
                  رابطہ صفحہ
                </Link>{' '}
                دیکھیں۔
              </p>
            </section>
          </div>
        ) : (
          <div className="space-y-6 text-sm text-ink leading-relaxed">
            <section className="space-y-2">
              <h2 className="font-display text-xl font-semibold">1. Information We Collect</h2>
              <p className="text-muted">
                OrderWala collects only the information needed to run restaurant QR ordering and floor
                operations:
              </p>
              <ul className="list-disc ps-5 space-y-1 text-muted">
                <li>
                  <strong>Staff & Owner Accounts:</strong> Name, work email address, role (Owner, Kitchen, Waiter, Cashier, or Platform Admin), and branch assignment created by an authorized administrator.
                </li>
                <li>
                  <strong>Order & Dining Records:</strong> Selected menu items, table labels, optional kitchen notes, ratings, and payment/invoice totals recorded by the restaurant.
                </li>
                <li>
                  <strong>Anonymous Customer Sessions:</strong> When a diner scans a table QR code, OrderWala creates a temporary anonymous session identifier so the customer can place orders and track their order status for that table without registering an account.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-xl font-semibold">2. Cloud Processing & Storage (Firebase)</h2>
              <p className="text-muted">
                OrderWala uses Google Firebase (Firebase Authentication and Cloud Firestore) as our
                cloud infrastructure and data processor to authenticate staff, store menu and order
                records, and synchronize live updates between diners, kitchens, and waiters.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-xl font-semibold">3. Cookies & Browser Storage</h2>
              <p className="text-muted">
                We use essential cookies and browser storage (Local Storage and Session Storage) to
                keep your active table cart, selected language (English or Urdu), dark/light theme
                preference, and authentication state working reliably, including offline menu caching.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-xl font-semibold">4. Third-Party Advertising (Google AdSense)</h2>
              <p className="text-muted">
                Restaurants operating on our Free ad-supported tier may display Google AdSense
                advertisements on guest QR menu and order status pages. Google and its partners use
                cookies to serve ads based on a user’s prior visits to this website or other websites
                on the internet.
              </p>
              <p className="text-muted">
                You may opt out of personalized advertising at any time by visiting{' '}
                <a
                  href="https://adssettings.google.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-forest dark:text-kiwi underline underline-offset-4"
                >
                  Google Ads Settings
                </a>
                . You can also learn how Google uses data when you visit partner sites at{' '}
                <a
                  href="https://policies.google.com/technologies/partner-sites"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-forest dark:text-kiwi underline underline-offset-4"
                >
                  https://policies.google.com/technologies/partner-sites
                </a>
                .
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-xl font-semibold">5. Contact</h2>
              <p className="text-muted">
                If you have questions about this Privacy Policy or wish to request account data removal,
                please email{' '}
                <a
                  href="mailto:fazianali793@gmail.com"
                  className="text-forest dark:text-kiwi underline underline-offset-4"
                >
                  fazianali793@gmail.com
                </a>{' '}
                or visit our{' '}
                <Link to={PUBLIC_ROUTES.contact} className="text-forest dark:text-kiwi underline underline-offset-4">
                  Contact page
                </Link>
                .
              </p>
            </section>
          </div>
        )}
      </article>
    </PublicShell>
  );
};
