import React from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Mail, MessageCircle, ShieldCheck } from 'lucide-react';
import { PublicShell, usePublicLanguage } from '../components/layout/PublicShell';
import { PUBLIC_ROUTES } from '../lib/routes';

const CONTACT_EMAIL = 'fazianali793@gmail.com';
const WHATSAPP_NUMBER_DISPLAY = '+92 334 9851756';
const WHATSAPP_URL = 'https://wa.me/923349851756?text=Assalam-o-Alaikum%2C%20I%20would%20like%20to%20learn%20about%20OrderWala%20for%20my%20restaurant.';

export const ContactPage: React.FC = () => {
  const [lang, toggleLang] = usePublicLanguage();
  const isUr = lang === 'ur';

  return (
    <PublicShell lang={lang} onToggleLang={toggleLang}>
      <section className="container-staff py-10 md:py-14 max-w-4xl space-y-8">
        <header className="space-y-2 pb-6 border-b border-dashed border-hairline">
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-ink">
            {isUr ? 'ہم سے رابطہ کریں' : 'Contact OrderWala'}
          </h1>
          <p className="text-sm text-muted leading-relaxed max-w-2xl">
            {isUr
              ? 'نئی برانچ آن بورڈ کرنے، سبسکرپشن پلان منتخب کرنے یا سپورٹ کے لیے ای میل یا واٹس ایپ پر رابطہ کریں۔'
              : 'Reach out to onboard your restaurant branch, discuss subscription plans, or request technical support.'}
          </p>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
          <article className="h-full bg-card border border-hairline rounded-[6px] p-6 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-forest dark:text-kiwi">
                <Mail className="w-4 h-4 shrink-0" />
                <span>{isUr ? 'ای میل سپورٹ' : 'Email Support'}</span>
              </div>
              <h2 className="font-display text-xl font-semibold text-ink">
                {CONTACT_EMAIL}
              </h2>
              <p className="text-sm text-muted leading-relaxed">
                {isUr
                  ? 'برانچ سیٹ اپ، پرائیویسی سوالات یا پارٹنر اشتہارات کے لیے براہِ راست ای میل کریں۔'
                  : 'Best for restaurant onboarding, subscription billing inquiries, and privacy requests.'}
              </p>
            </div>
            <a
              href={`mailto:${CONTACT_EMAIL}?subject=OrderWala%20Restaurant%20Inquiry`}
              className="btn-primary w-full sm:w-auto self-start"
            >
              <Mail className="w-4 h-4 shrink-0" />
              <span>{isUr ? 'ای میل بھیجیں' : 'Send email'}</span>
            </a>
          </article>

          <article className="h-full bg-card border border-hairline rounded-[6px] p-6 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-carrot">
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>{isUr ? 'واٹس ایپ ڈیمو اور سیلز' : 'WhatsApp Onboarding'}</span>
              </div>
              <h2 className="font-display text-xl font-semibold text-ink tabular-nums">
                {WHATSAPP_NUMBER_DISPLAY}
              </h2>
              <p className="text-sm text-muted leading-relaxed">
               {isUr
  ? '\u0641\u0648\u0631\u06CC \u0688\u06CC\u0645\u0648 \u0627\u0648\u0631 \u0642\u06CC\u0645\u062A \u06A9\u06CC \u0645\u0639\u0644\u0648\u0645\u0627\u062A \u06A9\u06D2 \u0644\u06CC\u06D2 \u0648\u0627\u0679\u0633 \u0627\u06CC\u067E \u067E\u0631 \u067E\u06CC\u063A\u0627\u0645 \u0628\u06BE\u06CC\u062C\u06CC\u06BA\u06D4'
  : 'Message us on WhatsApp for a quick branch walkthrough and QR menu setup.'}
              </p>
            </div>
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary w-full sm:w-auto self-start hover:border-carrot"
            >
              <span>{isUr ? 'واٹس ایپ کھولیں' : 'Chat on WhatsApp'}</span>
              <ExternalLink className="w-4 h-4 shrink-0" />
            </a>
          </article>
        </div>

        <div className="bg-card border border-hairline rounded-[6px] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-semibold text-ink">
              <ShieldCheck className="w-4 h-4 text-forest dark:text-kiwi shrink-0" />
              <span>{isUr ? 'کیا آپ کے پاس اسٹاف اکاؤنٹ پہلے سے موجود ہے؟' : 'Already have a restaurant staff account?'}</span>
            </div>
            <p className="text-xs text-muted">
              {isUr
                ? 'اپنے کچن، ویٹر، کیشیئر یا اونر ڈیش بورڈ تک رسائی کے لیے سائن ان کریں۔'
                : 'Sign in directly to access your Kitchen, Waiter, Cashier, or Owner console.'}
            </p>
          </div>
          <Link to={PUBLIC_ROUTES.login} className="btn-secondary whitespace-nowrap shrink-0">
            {isUr ? 'اسٹاف لاگ ان' : 'Staff login'}
          </Link>
        </div>
      </section>
    </PublicShell>
  );
};
