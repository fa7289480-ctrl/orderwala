import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Check } from 'lucide-react';
import { PublicShell, usePublicLanguage } from '../components/layout/PublicShell';
import { EASE_OUT } from '../components/shared/MotionPrimitives';
import { formatRs } from '../lib/pricing';
import { PUBLIC_ROUTES } from '../lib/routes';
import { fetchPublicPlans } from '../services/firestoreService';
import type { Plan } from '../types/models';

interface DisplayPlan {
  id: string;
  name: string;
  priceLabel: string;
  priceSub: string;
  limitsLine: string;
  highlights: string[];
  featured?: boolean;
}

const STATIC_PLANS_EN: DisplayPlan[] = [
  {
    id: 'static_free',
    name: 'Free',
    priceLabel: 'Rs 0',
    priceSub: 'Ad-supported',
    limitsLine: 'Up to 6 tables · 2 staff accounts · 300 orders/mo',
    highlights: [
      'QR table menu in English & Urdu',
      'Live customer order status tracker',
      'Ad-supported guest menu banner',
    ],
  },
  {
    id: 'static_basic',
    name: 'Basic',
    priceLabel: 'Rs 4,999',
    priceSub: 'per month · ad-free',
    limitsLine: 'Up to 15 tables · 6 staff accounts · 2,000 orders/mo',
    highlights: [
      'Ad-free QR dining menu & receipts',
      'Live Kitchen Display & Waiter Floor Console',
      'Cashier POS & daily order exports',
    ],
  },
  {
    id: 'static_pro',
    name: 'Pro',
    priceLabel: 'Rs 9,999',
    priceSub: 'per month · full suite',
    limitsLine: 'Up to 60 tables · 25 staff accounts · 15,000 orders/mo',
    highlights: [
      'Everything in Basic plus recipe inventory',
      'Reservations, delivery riders & customer loyalty',
      'Expenses ledger, shifts & P&L reports',
    ],
    featured: true,
  },
];

const STATIC_PLANS_UR: DisplayPlan[] = [
  {
    id: 'static_free',
    name: 'فری پلان',
    priceLabel: 'Rs 0',
    priceSub: 'اشتہارات کے ساتھ مفت',
    limitsLine: '6 میزیں · 2 اسٹاف اکاؤنٹس · 300 آرڈرز ماہانہ',
    highlights: [
      'انگریزی اور اردو میں کیو آر مینو',
      'کسٹمر کے لیے لائیو آرڈر اسٹیٹس',
      'مہمانوں کے مینو پر اشتہارات',
    ],
  },
  {
    id: 'static_basic',
    name: 'بیسک',
    priceLabel: 'Rs 4,999',
    priceSub: 'ماہانہ · اشتہارات کے بغیر',
    limitsLine: '15 میزیں · 6 اسٹاف اکاؤنٹس · 2,000 آرڈرز ماہانہ',
    highlights: [
      'اشتہارات سے پاک کیو آر مینو اور رسیدیں',
      'لائیو کچن ڈسپلے اور ویٹر کنسول',
      'کیشیئر پی او ایس اور روزانہ رپورٹس',
    ],
  },
  {
    id: 'static_pro',
    name: 'پرو',
    priceLabel: 'Rs 9,999',
    priceSub: 'ماہانہ · مکمل نظام',
    limitsLine: '60 میزیں · 25 اسٹاف اکاؤنٹس · 15,000 آرڈرز ماہانہ',
    highlights: [
      'بیسک کی تمام سہولیات بمع انوینٹری',
      'ٹیبل ریزرویشن، ڈیلیوری اور لائلٹی',
      'اخراجات، شفٹ اور نفع نقصان کی رپورٹس',
    ],
    featured: true,
  },
];

export const LandingPage: React.FC = () => {
  const [lang, toggleLang] = usePublicLanguage();
  const reduced = useReducedMotion();
  const isUr = lang === 'ur';

  const [publicPlans, setPublicPlans] = useState<Plan[] | null>(null);

  useEffect(() => {
    let mounted = true;
    void fetchPublicPlans().then((rows) => {
      if (mounted && rows.length > 0) {
        setPublicPlans(rows);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const displayPlans: DisplayPlan[] = React.useMemo(() => {
    if (publicPlans && publicPlans.length > 0) {
      return publicPlans.map((p, idx) => {
        const isFree = p.priceMonthly === 0;
        return {
          id: p.id,
          name: p.name,
          priceLabel: isFree ? 'Rs 0' : formatRs(p.priceMonthly),
          priceSub: isFree
            ? isUr
              ? 'اشتہارات کے ساتھ مفت'
              : 'Ad-supported'
            : isUr
              ? 'ماہانہ'
              : 'per month',
          limitsLine: isUr
            ? `${p.maxTables} میزیں · ${p.maxStaff} اسٹاف · ${p.maxOrdersPerMonth.toLocaleString()} آرڈرز/ماہ`
            : `Up to ${p.maxTables} tables · ${p.maxStaff} staff · ${p.maxOrdersPerMonth.toLocaleString()} orders/mo`,
          highlights:
            p.features && p.features.length > 0
              ? p.features.slice(0, 4)
              : isFree
                ? [isUr ? 'انگریزی اور اردو کیو آر مینو' : 'Bilingual English & Urdu QR Menu']
                : [isUr ? 'مکمل کچن اور ویٹر کنسول' : 'Kitchen Display & Waiter Console'],
          featured: idx === publicPlans.length - 1 && !isFree,
        };
      });
    }
    return isUr ? STATIC_PLANS_UR : STATIC_PLANS_EN;
  }, [publicPlans, isUr]);

  const capabilities = isUr
    ? [
        {
          num: '01',
          title: 'کیو آر ٹیبل آرڈرنگ',
          body: 'مہمان بغیر کسی ایپ کے اپنے فون سے میز کا کیو آر کوڈ اسکین کر کے مینو دیکھتے ہیں اور براہِ راست آرڈر دیتے ہیں۔',
        },
        {
          num: '02',
          title: 'لائیو کچن ڈسپلے',
          body: 'نئے آرڈر فوراً کچن اسکرین پر ٹائمر کے ساتھ ظاہر ہوتے ہیں۔ کوئی بھی ڈش ختم ہو تو ایک کلک میں مینو سے بند کریں۔',
        },
        {
          num: '03',
          title: 'ویٹر اور کیشیئر پی او ایس',
          body: 'میزوں کی صورتحال، ویٹر کالز، بل کی درخواست اور ڈسکاؤنٹ یا ادائیگی کی وصولی ایک ہی اسکرین سے سنبھالیں۔',
        },
        {
          num: '04',
          title: 'دو لسانی اردو و انگریزی مینو',
          body: 'صارف ایک بٹن سے اردو یا انگریزی مینو منتخب کر سکتا ہے جبکہ رسیدیں اور ڈش کے نام دونوں زبانوں میں صاف نظر آتے ہیں۔',
        },
        {
          num: '05',
          title: 'انوینٹری اور نفع نقصان کی رپورٹس',
          body: 'اجزاء کا اسٹاک، ریسیپی کٹوتی، روزانہ اخراجات، شفٹ کیش ڈراور اور سیلز رپورٹس ہر برانچ کے لیے محفوظ رہتی ہیں۔',
        },
      ]
    : [
        {
          num: '01',
          title: 'QR Table Ordering',
          body: 'Guests scan a printed table QR code in any mobile browser—no app download required—and send orders straight to the floor.',
        },
        {
          num: '02',
          title: 'Live Kitchen Display',
          body: 'Tickets arrive instantly in the kitchen with elapsed prep timers, dish notes, and one-tap 86 availability controls.',
        },
        {
          num: '03',
          title: 'Waiter & Cashier POS Console',
          body: 'Track table occupancy, respond to Call Waiter and Request Bill alerts, apply authorized discounts, and settle payments.',
        },
        {
          num: '04',
          title: 'Bilingual English & Urdu Menu',
          body: 'Switch seamlessly between English and right-to-left Urdu menus, printed order slips, and live order status updates.',
        },
        {
          num: '05',
          title: 'Inventory, Expenses & P&L Reports',
          body: 'Manage ingredient stock, recipe deductions, supplier purchases, staff shifts, cash drawer reconciliation, and daily P&L.',
        },
      ];

  const flowSteps = isUr
    ? [
        { step: '01', label: 'میز کیو آر اسکین', detail: 'فون براؤزر میں فوری مینو' },
        { step: '02', label: 'لائیو کچن ٹکٹ', detail: 'تیاری کا ٹائمر اور نوٹس' },
        { step: '03', label: 'ویٹر سروس کنسول', detail: 'ڈش پیش کریں اور میز سنبھالیں' },
        { step: '04', label: 'کیشیئر اور رپورٹس', detail: 'بل کی وصولی اور روزانہ حساب' },
      ]
    : [
        { step: '01', label: 'Table QR Scan', detail: 'Instant menu on guest phone' },
        { step: '02', label: 'Kitchen Ticket', detail: 'Real-time queue & prep timer' },
        { step: '03', label: 'Waiter Service', detail: 'Table status & guest alerts' },
        { step: '04', label: 'Cashier & Reports', detail: 'Payment settlement & P&L' },
      ];

  return (
    <PublicShell lang={lang} onToggleLang={toggleLang}>
      {/* Hero Section */}
      <section className="border-b border-hairline">
        <div className="container-staff py-10 md:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <motion.div
            initial={reduced ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduced ? 0 : 0.24, ease: EASE_OUT }}
            className="lg:col-span-7 flex flex-col justify-between gap-6"
          >
            <div className="space-y-4">
              <p className="text-xs font-medium text-muted">
                {isUr
                  ? 'پاکستانی ریسٹورنٹس، کیفیز اور ڈھابوں کے لیے'
                  : 'Built for Pakistani restaurants, cafes & dining halls'}
              </p>
              <h1 className="font-display text-[clamp(2rem,4vw,3.25rem)] leading-[1.12] font-semibold text-ink max-w-2xl">
                {isUr
                  ? 'کیو آر ٹیبل آرڈرنگ سے لے کر کچن اور روزانہ حساب تک مکمل نظام'
                  : 'QR table ordering, live kitchen tickets, and daily operations in one place.'}
              </h1>
              <p className="text-base text-muted leading-relaxed max-w-xl">
                {isUr
                  ? 'آرڈر والا آپ کے ہر میز کے لیے پرنٹ شدہ کیو آر مینو، کچن ڈسپلے، ویٹر کنسول، اردو و انگریزی سپورٹ اور رپورٹس فراہم کرتا ہے۔'
                  : 'OrderWala connects every dining table directly to your kitchen, waiters, and cashier with a bilingual English and Urdu menu and real-time reporting.'}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
              <Link
                to={PUBLIC_ROUTES.contact}
                className="btn-primary px-6 whitespace-nowrap shrink-0"
              >
                <span>{isUr ? 'ہم سے رابطہ کریں' : 'Contact us'}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </Link>
              <Link
                to={PUBLIC_ROUTES.login}
                className="btn-secondary px-6 whitespace-nowrap shrink-0"
              >
                {isUr ? 'اسٹاف لاگ ان' : 'Staff login'}
              </Link>
            </div>
          </motion.div>

          <motion.aside
            initial={reduced ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduced ? 0 : 0.24, delay: reduced ? 0 : 0.06, ease: EASE_OUT }}
            aria-label={isUr ? 'سسٹم کا طریقہ کار' : 'How OrderWala works'}
            className="lg:col-span-5 bg-card border border-hairline rounded-[6px] p-6 flex flex-col justify-between gap-4"
          >
            <div className="space-y-1 pb-3 border-b border-dashed border-hairline">
              <div className="font-display text-lg font-semibold text-ink">
                {isUr ? 'میز سے کچن تک براہِ راست رابطہ' : 'Table-to-Kitchen Workflow'}
              </div>
              <p className="text-xs text-muted">
                {isUr
                  ? 'ایک ہی پلیٹ فارم میں چار اہم مراحل'
                  : 'Four connected stages across every branch'}
              </p>
            </div>

            <ol className="divide-y divide-hairline">
              {flowSteps.map((row) => (
                <li key={row.step} className="py-3 flex items-baseline gap-3">
                  <span className="font-mono text-xs font-semibold text-carrot tabular-nums shrink-0">
                    {row.step}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-ink">{row.label}</div>
                    <div className="text-xs text-muted">{row.detail}</div>
                  </div>
                </li>
              ))}
            </ol>

            <div className="pt-3 border-t border-dashed border-hairline flex items-center justify-between text-xs text-muted">
              <span>{isUr ? 'فری اور ادا شدہ پلانز' : 'Free & paid SaaS tiers'}</span>
              <a
                href="#plans"
                className="font-medium text-forest dark:text-kiwi hover:underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                {isUr ? 'پلانز دیکھیں' : 'View plans'}
              </a>
            </div>
          </motion.aside>
        </div>
      </section>

      {/* Capabilities Section */}
      <section id="features" className="border-b border-hairline">
        <div className="container-staff py-12 md:py-16 space-y-8">
          <div className="max-w-2xl space-y-2">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-ink">
              {isUr ? 'ریسٹورنٹ آپریشنز کے لیے تمام بنیادی سہولیات' : 'Built around how dining rooms actually run'}
            </h2>
            <p className="text-sm text-muted leading-relaxed">
              {isUr
                ? 'پرنٹ شدہ کیو آر شیٹس سے لے کر انوینٹری اور نفع نقصان تک ہر ماڈیول ایک دوسرے سے جڑا ہوا ہے۔'
                : 'Every station stays synchronized without manual ticket re-entry or disconnected spreadsheets.'}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-6 gap-4 items-stretch">
            {capabilities.map((item, idx) => (
              <article
                key={item.num}
                className={`card-lift h-full bg-card border border-hairline rounded-[6px] p-5 md:p-6 flex flex-col justify-between gap-3 ${
                  idx < 2 ? 'md:col-span-3' : 'md:col-span-2'
                }`}
              >
                <div className="space-y-2">
                  <div className="font-mono text-xs font-semibold text-carrot tabular-nums">
                    {item.num}
                  </div>
                  <h3 className="font-display text-lg font-semibold text-ink">
                    {item.title}
                  </h3>
                  <p className="text-sm text-muted leading-relaxed">{item.body}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Plans Section */}
      <section id="plans" className="border-b border-hairline">
        <div className="container-staff py-12 md:py-16 space-y-8">
          <div className="max-w-2xl space-y-2">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-ink">
              {isUr ? 'ہر برانچ کے لیے موزوں پلانز' : 'Transparent plans for every branch size'}
            </h2>
            <p className="text-sm text-muted leading-relaxed">
              {isUr
                ? 'اشتہارات پر مبنی مفت پلان سے آغاز کریں یا مکمل آپریشنل ماڈیولز کے لیے بیسک یا پرو منتخب کریں۔'
                : 'Start on our ad-supported Free plan or upgrade as your tables, staff, and monthly orders grow.'}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
            {displayPlans.map((plan) => (
              <article
                key={plan.id}
                className={`card-lift h-full bg-card rounded-[6px] p-6 flex flex-col justify-between gap-6 border ${
                  plan.featured ? 'border-forest dark:border-kiwi' : 'border-hairline'
                }`}
              >
                <div className="space-y-4">
                  <div className="space-y-1">
                    <h3 className="font-display text-xl font-semibold text-ink">
                      {plan.name}
                    </h3>
                    <div className="flex items-baseline gap-2">
                      <span className="font-display text-2xl font-semibold text-carrot tabular-nums">
                        {plan.priceLabel}
                      </span>
                      <span className="text-xs text-muted">{plan.priceSub}</span>
                    </div>
                  </div>

                  <p className="text-xs text-muted pb-3 border-b border-dashed border-hairline tabular-nums">
                    {plan.limitsLine}
                  </p>

                  <ul className="space-y-2 text-sm text-ink">
                    {plan.highlights.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-forest dark:text-kiwi shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  to={PUBLIC_ROUTES.contact}
                  className={plan.featured ? 'btn-primary w-full' : 'btn-secondary w-full'}
                >
                  {isUr ? 'برانچ شروع کریں' : 'Contact us to get started'}
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Conversion CTA Section */}
      <section>
        <div className="container-staff py-12 md:py-16">
          <div className="bg-card border border-hairline rounded-[6px] p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <h2 className="font-display text-xl sm:text-2xl font-semibold text-ink">
                {isUr
                  ? 'اپنے ریسٹورنٹ میں کیو آر آرڈرنگ شروع کرنے کے لیے تیار ہیں؟'
                  : 'Ready to launch OrderWala in your restaurant?'}
              </h2>
              <p className="text-sm text-muted leading-relaxed">
                {isUr
                  ? 'برانچ آن بورڈنگ، پلانز یا ڈیمو کے لیے ہم سے رابطہ کریں، یا اگر آپ کے پاس اسٹاف اکاؤنٹ موجود ہے تو لاگ ان کریں۔'
                  : 'Reach out to onboard your branch, review plans, or sign in with your existing staff or owner account.'}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 shrink-0">
              <Link
                to={PUBLIC_ROUTES.contact}
                className="btn-primary whitespace-nowrap shrink-0"
              >
                {isUr ? 'ہم سے رابطہ کریں' : 'Contact us'}
              </Link>
              <Link
                to={PUBLIC_ROUTES.login}
                className="btn-secondary whitespace-nowrap shrink-0"
              >
                {isUr ? 'اسٹاف لاگ ان' : 'Staff login'}
              </Link>
            </div>
          </div>
        </div>
      </section>
    </PublicShell>
  );
};
