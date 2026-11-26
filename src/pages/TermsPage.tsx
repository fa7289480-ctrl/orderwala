import React from 'react';
import { Link } from 'react-router-dom';
import { PublicShell, usePublicLanguage } from '../components/layout/PublicShell';
import { PUBLIC_ROUTES } from '../lib/routes';

export const TermsPage: React.FC = () => {
  const [lang, toggleLang] = usePublicLanguage();
  const isUr = lang === 'ur';

  return (
    <PublicShell lang={lang} onToggleLang={toggleLang}>
      <article className="container-staff py-10 md:py-14 max-w-3xl space-y-8">
        <header className="space-y-2 pb-6 border-b border-dashed border-hairline">
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-ink">
            {isUr ? 'شرائطِ استعمال' : 'Terms of Service'}
          </h1>
          <p className="text-xs text-muted">
            {isUr ? 'آخری بار اپ ڈیٹ: 26 نومبر 2026' : 'Last updated: November 26, 2026'}
          </p>
        </header>

        {isUr ? (
          <div className="space-y-6 text-sm text-ink leading-relaxed">
            <section className="space-y-2">
              <h2 className="font-display text-xl font-semibold">1. سروس کا دائرہ کار</h2>
              <p className="text-muted">
                آرڈر والا ریسٹورنٹس کو کیو آر مینو، ٹیبل آرڈرنگ، کچن ڈسپلے، ویٹر کنسول اور آپریشنل رپورٹس کے لیے سافٹ ویئر
                فراہم کرتا ہے۔ ہر ریسٹورنٹ اپنے مینو، قیمتوں، ٹیکس کی شرح اور کھانے کی فراہمی کا خود ذمہ دار ہے۔
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-xl font-semibold">2. اکاؤنٹس اور ذمہ داری</h2>
              <p className="text-muted">
                اسٹاف اور مالک اکاؤنٹس کے لاگ ان تفصیلات کی حفاظت متعلقہ ریسٹورنٹ کی ذمہ داری ہے۔ کسی بھی غیر مجاز استعمال
                کی صورت میں فوری طور پر اکاؤنٹ کا پاس ورڈ تبدیل کریں یا سٹاف رسائی بند کریں۔
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-xl font-semibold">3. آرڈرز، ادائیگیاں اور فری پلان</h2>
              <p className="text-muted">
                کیو آر مینو کے ذریعے دیے جانے والے آرڈرز براہِ راست ریسٹورنٹ کو موصول ہوتے ہیں اور بل کی ادائیگی ریسٹورنٹ
                میں کی جاتی ہے۔ فری پلان پر چلنے والے ریسٹورنٹ مینو پر اشتہارات دکھائے جاتے ہیں جبکہ ادا شدہ پلانز ماہانہ یا
                سالانہ سبسکرپشن کے مطابق چلتے ہیں۔
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-xl font-semibold">4. مناسب استعمال اور دستیابی</h2>
              <p className="text-muted">
                سسٹم میں مداخلت، جعلی آرڈرز بھیجنے یا دیگر ریسٹورنٹس کے ڈیٹا تک غیر مجاز رسائی کی کوشش سختی سے ممنوع ہے۔
                سروس کی دستیابی انٹرنیٹ اور فائر بیس کلاؤڈ انفراسٹرکچر پر منحصر ہے۔
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-xl font-semibold">5. رابطہ</h2>
              <p className="text-muted">
                کسی بھی سوال کے لیے{' '}
                <a
                  href="mailto:fazianali793@gmail.com"
                  className="text-forest dark:text-kiwi underline underline-offset-4"
                >
                  fazianali793@gmail.com
                </a>{' '}
                پر رابطہ کریں یا{' '}
                <Link to={PUBLIC_ROUTES.privacy} className="text-forest dark:text-kiwi underline underline-offset-4">
                  پرائیویسی پالیسی
                </Link>{' '}
                پڑھیں۔
              </p>
            </section>
          </div>
        ) : (
          <div className="space-y-6 text-sm text-ink leading-relaxed">
            <section className="space-y-2">
              <h2 className="font-display text-xl font-semibold">1. What OrderWala Provides</h2>
              <p className="text-muted">
                OrderWala provides software tools for restaurants to publish QR menus, receive table
                orders, coordinate kitchen and waiter workflows, and review operational reports. Each
                participating restaurant is solely responsible for its menu accuracy, pricing, taxes,
                food preparation, and guest service.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-xl font-semibold">2. Restaurant & Staff Accounts</h2>
              <p className="text-muted">
                Restaurant owners are responsible for managing staff accounts and safeguarding login
                credentials. Only authorized personnel should be granted Owner, Waiter, Cashier, or
                Kitchen access, and inactive staff accounts should be deactivated promptly.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-xl font-semibold">3. Orders, Billing & Free Plan</h2>
              <p className="text-muted">
                Guest orders placed via table QR codes are settled directly with the restaurant unless
                explicitly stated otherwise. Branches using the Free plan may display third-party or
                partner advertisements on customer menu pages. Paid plans follow the agreed monthly or
                yearly billing cycle and feature limits.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-xl font-semibold">4. Acceptable Use & Availability</h2>
              <p className="text-muted">
                You agree not to misuse the platform, submit fraudulent orders, bypass plan quotas, or
                attempt unauthorized access to another restaurant’s records. While we work to keep
                OrderWala reliable, the service is provided on an “as available” basis without
                uninterrupted uptime guarantees.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-xl font-semibold">5. Contact</h2>
              <p className="text-muted">
                For questions regarding these terms, write to{' '}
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
