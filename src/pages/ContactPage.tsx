import React, { useState } from 'react';
import { Mail, MapPin, Phone, Send } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useShop } from '../context/ShopContext';
import { BackButton } from '../components/BackButton';

export const ContactPage: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const { user, publicConfig, showToast } = useShop();
  const [name, setName] = useState(user?.displayName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const id = `sup_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const payload: Record<string, unknown> = {
        id,
        name: name.trim(),
        email: email.trim(),
        subject: subject.trim(),
        message: message.trim(),
        status: 'new',
        createdAt: serverTimestamp(),
      };
      if (user?.uid) {
        payload.userId = user.uid;
      }
      await setDoc(doc(db, 'supportMessages', id), payload);
      setSubmitted(true);
      setSubject('');
      setMessage('');
      showToast('Inquiry received by ShopMate AI Concierge.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to submit inquiry.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-12 sm:py-14">
      <BackButton onClick={onBack} className="mb-5" />
      <div className="border-b border-[#E5DFD3] pb-6 mb-10">
        <p className="text-[11px] uppercase tracking-[0.22em] text-[#7D612C] mb-1">
          Atelier Concierge
        </p>
        <h1 className="font-serif text-3xl sm:text-5xl font-semibold text-[#18181B]">
          Contact ShopMate AI
        </h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-[#F1EDE4] border border-[#DED7CA] p-6 space-y-5">
            <h2 className="font-serif text-2xl text-[#18181B]">Customer Support Desk</h2>
            <p className="text-sm text-[#6B655D] leading-relaxed">
              Reach our styling and fulfillment concierge for sizing guidance, order updates, or bespoke tailoring inquiries. Details below reflect configurable environment settings.
            </p>

            <div className="space-y-3 text-sm pt-2">
              <div className="flex items-start gap-3">
                <Mail className="w-4 h-4 text-[#7D612C] mt-0.5 shrink-0" />
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-[#6B655D]">
                    Concierge Email (Configurable)
                  </p>
                  <p className="font-medium text-[#18181B]">{publicConfig.businessEmail}</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Phone className="w-4 h-4 text-[#7D612C] mt-0.5 shrink-0" />
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-[#6B655D]">
                    Support Line (Configurable)
                  </p>
                  <p className="font-mono text-[#18181B]">{publicConfig.businessPhone}</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-[#7D612C] mt-0.5 shrink-0" />
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-[#6B655D]">
                    Atelier Address (Configurable)
                  </p>
                  <p className="text-[#18181B]">{publicConfig.businessAddress}</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7">
          <form
            onSubmit={handleSubmit}
            className="bg-[#F1EDE4] border border-[#DED7CA] p-6 sm:p-8 space-y-4"
          >
            <h2 className="font-serif text-2xl text-[#18181B]">Send a Message</h2>

            {submitted && (
              <div className="bg-white border border-[#A68446] p-4 text-sm text-[#18181B]">
                Thank you. Your inquiry has been logged in our support ledger.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs uppercase tracking-[0.12em] text-[#6B655D] mb-1">
                  Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D4CCB9]"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-[0.12em] text-[#6B655D] mb-1">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D4CCB9]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs uppercase tracking-[0.12em] text-[#6B655D] mb-1">
                Subject
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Order sizing or delivery inquiry"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D4CCB9]"
              />
            </div>

            <div>
              <label className="block text-xs uppercase tracking-[0.12em] text-[#6B655D] mb-1">
                Message
              </label>
              <textarea
                rows={4}
                required
                minLength={5}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="How can our concierge team assist you?"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D4CCB9]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-3 bg-[#18181B] text-white text-xs uppercase tracking-[0.15em] inline-flex items-center gap-2 hover:bg-[#3F3F46]"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{submitting ? 'Sending...' : 'Submit Inquiry'}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
