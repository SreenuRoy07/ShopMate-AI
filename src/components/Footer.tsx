import React, { useState } from 'react';
import { AppRoute } from './Header';
import { PolicySection } from '../pages/PoliciesPage';
import { useShop } from '../context/ShopContext';

interface FooterProps {
  onNavigate: (
    route: AppRoute,
    params?: { category?: string; policy?: PolicySection }
  ) => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  const { showToast } = useShop();
  const [newsletterEmail, setNewsletterEmail] = useState('');

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    setNewsletterEmail('');
    showToast('Subscribed to ShopMate AI Atelier Dispatches.', 'success');
  };

  return (
    <footer className="bg-[#18181B] text-[#D6CFC2] border-t border-[#2E2E32]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-14 grid grid-cols-1 md:grid-cols-12 gap-10">
        <div className="md:col-span-4 space-y-3">
          <p className="font-serif text-2xl text-white font-semibold">ShopMate AI</p>
          <p className="text-xs uppercase tracking-[0.18em] text-[#D4B475]">
            Style Smarter. Shop Better. Rule Your Look.
          </p>
          <p className="text-xs text-[#9E978D] leading-relaxed max-w-sm">
            An exclusively men&apos;s luxury fashion destination modeled and styled by Sheru Bhai, uniting editorial tailoring with Gemini AI guidance.
          </p>
        </div>

        <div className="md:col-span-2 space-y-2.5 text-xs">
          <p className="uppercase tracking-[0.16em] text-white font-semibold mb-3">
            Collections
          </p>
          {['Clothing', 'Footwear', 'Accessories', 'Bags', 'Grooming'].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => onNavigate('shop', { category: cat })}
              className="block hover:text-white transition-colors"
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="md:col-span-3 space-y-2.5 text-xs">
          <p className="uppercase tracking-[0.16em] text-white font-semibold mb-3">
            Client Care
          </p>
          <button type="button" onClick={() => onNavigate('contact')} className="block hover:text-white">
            Contact Us &amp; Support
          </button>
          <button
            type="button"
            onClick={() => onNavigate('policies', { policy: 'faq' })}
            className="block hover:text-white"
          >
            FAQs
          </button>
          <button
            type="button"
            onClick={() => onNavigate('policies', { policy: 'shipping' })}
            className="block hover:text-white"
          >
            Shipping Policy
          </button>
          <button
            type="button"
            onClick={() => onNavigate('policies', { policy: 'returns' })}
            className="block hover:text-white"
          >
            Return &amp; Refund Policy
          </button>
          <button
            type="button"
            onClick={() => onNavigate('policies', { policy: 'privacy' })}
            className="block hover:text-white"
          >
            Privacy Policy &amp; Terms
          </button>
        </div>

        <div className="md:col-span-3 space-y-3">
          <p className="text-xs uppercase tracking-[0.16em] text-white font-semibold">
            Atelier Newsletter
          </p>
          <p className="text-xs text-[#9E978D]">
            Receive seasonal lookbooks and Sheru Bhai styling edits.
          </p>
          <form onSubmit={handleSubscribe} className="flex">
            <input
              type="email"
              required
              value={newsletterEmail}
              onChange={(e) => setNewsletterEmail(e.target.value)}
              placeholder="Email address"
              className="flex-1 px-3 py-2 text-xs bg-[#242429] border border-white/15 text-white placeholder:text-[#8E877D] focus:outline-none"
            />
            <button
              type="submit"
              className="px-4 py-2 bg-[#A68446] text-white text-xs uppercase tracking-wider hover:bg-[#8E6F38]"
            >
              Join
            </button>
          </form>
        </div>
      </div>

      <div className="border-t border-white/10 py-5 px-4 sm:px-8 max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[#8E877D]">
        <span>© {new Date().getFullYear()} ShopMate AI. All rights reserved.</span>
        <span>Exclusively Men&apos;s Fashion · Styled with Sheru Bhai</span>
      </div>
    </footer>
  );
};
