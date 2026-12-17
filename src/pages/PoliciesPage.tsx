import React, { useEffect, useState } from 'react';
import { BackButton } from '../components/BackButton';

export type PolicySection = 'faq' | 'shipping' | 'returns' | 'refunds' | 'privacy' | 'terms';

interface PoliciesPageProps {
  initialSection?: PolicySection;
  onSectionChange?: (section: PolicySection) => void;
  onBack: () => void;
}

export const PoliciesPage: React.FC<PoliciesPageProps> = ({
  initialSection = 'faq',
  onSectionChange,
  onBack,
}) => {
  const [section, setSection] = useState<PolicySection>(initialSection);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  const handleSelectSection = (next: PolicySection) => {
    setSection(next);
    onSectionChange?.(next);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-8 py-12 sm:py-14">
      <BackButton onClick={onBack} className="mb-5" />
      <div className="border-b border-[#E5DFD3] pb-6 mb-8">
        <p className="text-[11px] uppercase tracking-[0.22em] text-[#7D612C] mb-1">
          Client Care & Governance
        </p>
        <h1 className="font-serif text-3xl sm:text-5xl font-semibold text-[#18181B]">
          Atelier Policies & FAQs
        </h1>
      </div>

      <div className="flex flex-wrap gap-2 mb-8">
        {(
          [
            { id: 'faq', label: 'FAQs' },
            { id: 'shipping', label: 'Shipping Policy' },
            { id: 'returns', label: 'Return Policy' },
            { id: 'refunds', label: 'Refund Policy' },
            { id: 'privacy', label: 'Privacy Policy' },
            { id: 'terms', label: 'Terms & Conditions' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => handleSelectSection(tab.id)}
            className={`px-4 py-2 text-xs uppercase tracking-[0.12em] border ${
              section === tab.id
                ? 'bg-[#18181B] text-white border-[#18181B]'
                : 'bg-[#F1EDE4] text-[#18181B] border-[#DED7CA]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="bg-[#F1EDE4] border border-[#DED7CA] p-6 sm:p-8 space-y-5 text-sm text-[#4A4640] leading-relaxed">
        {section === 'faq' && (
          <div className="space-y-4">
            <h2 className="font-serif text-2xl text-[#18181B]">Frequently Asked Questions</h2>
            <div>
              <h3 className="font-semibold text-[#18181B]">How does Style Sheru work?</h3>
              <p>Select any shirt, jacket, trousers, footwear, watch, or accessory in Style Sheru to preview coordinated colours and layers on Sheru Bhai alongside real-time Gemini styling feedback.</p>
            </div>
            <div>
              <h3 className="font-semibold text-[#18181B]">Are the products shown in the store real inventory?</h3>
              <p>Initial seeded items are clearly labeled as Demonstration Catalogue data for evaluation. Administrators can replace them with live inventory via the Admin Console.</p>
            </div>
            <div>
              <h3 className="font-semibold text-[#18181B]">Which payment methods are supported?</h3>
              <p>Cash on Delivery (COD) is supported out of the box, and Razorpay online payments activate automatically when server Razorpay credentials are configured.</p>
            </div>
          </div>
        )}

        {section === 'shipping' && (
          <div className="space-y-3">
            <h2 className="font-serif text-2xl text-[#18181B]">Shipping Policy</h2>
            <p>Standard delivery is complimentary on all orders above ₹2,499 (₹149 below threshold) and dispatches within 24–48 business hours.</p>
            <p>Express delivery (1–2 business days, ₹199) and Atelier Concierge garment-bag dispatch (₹499) are selectable at checkout.</p>
          </div>
        )}

        {section === 'returns' && (
          <div className="space-y-3">
            <h2 className="font-serif text-2xl text-[#18181B]">Return Policy</h2>
            <p>Unworn garments and footwear with original tags may be returned within 14 days of delivery. Fragrances and opened grooming products are final sale for hygiene assurance.</p>
          </div>
        )}

        {section === 'refunds' && (
          <div className="space-y-3">
            <h2 className="font-serif text-2xl text-[#18181B]">Refund Policy</h2>
            <p>Eligible cancellations prior to dispatch and approved returns are refunded to the original Razorpay payment instrument within 5–7 business days. Track refund status directly in My Orders.</p>
          </div>
        )}

        {section === 'privacy' && (
          <div className="space-y-3">
            <h2 className="font-serif text-2xl text-[#18181B]">Privacy Policy</h2>
            <p>Customer PII (email, phone, delivery addresses) is isolated in owner-restricted Firestore subcollections. Payment card details are never stored by ShopMate AI.</p>
          </div>
        )}

        {section === 'terms' && (
          <div className="space-y-3">
            <h2 className="font-serif text-2xl text-[#18181B]">Terms & Conditions</h2>
            <p>All AI styling previews and generated imagery serve as visual fashion guidance. Prices are denominated in INR and inclusive of applicable taxes.</p>
          </div>
        )}
      </div>
    </div>
  );
};
