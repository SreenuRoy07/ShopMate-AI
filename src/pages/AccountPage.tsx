import React, { useEffect, useState } from 'react';
import { CheckCircle2, LogOut, MapPin, Package, Shield, Trash2, User as UserIcon } from 'lucide-react';
import { useShop } from '../context/ShopContext';
import { AppRoute } from '../components/Header';
import { BackButton } from '../components/BackButton';

interface AccountPageProps {
  onNavigate: (route: AppRoute) => void;
  onBack: () => void;
  authSubMode?: 'login' | 'register' | 'reset';
  onAuthSubModeChange?: (mode: 'login' | 'register' | 'reset') => void;
}

export const AccountPage: React.FC<AccountPageProps> = ({
  onNavigate,
  onBack,
  authSubMode = 'login',
  onAuthSubModeChange,
}) => {
  const {
    user,
    authReady,
    isAdmin,
    profilePhone,
    updateCustomerProfile,
    loginWithGoogle,
    loginWithEmail,
    registerWithEmail,
    resetPassword,
    resendVerificationEmail,
    refreshAuthUser,
    logout,
    addresses,
    saveAddress,
    deleteAddress,
    orders,
    wishlistIds,
    showToast,
  } = useShop();

  const [localAuthMode, setLocalAuthMode] = useState<'login' | 'register' | 'reset'>(authSubMode);
  const authMode = onAuthSubModeChange ? authSubMode : localAuthMode;
  const setAuthMode = (mode: 'login' | 'register' | 'reset') => {
    setLocalAuthMode(mode);
    onAuthSubModeChange?.(mode);
  };
  const [nameInput, setNameInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [editName, setEditName] = useState(user?.displayName || '');
  const [editPhone, setEditPhone] = useState(profilePhone || '');
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    setLocalAuthMode(authSubMode);
  }, [authSubMode]);

  useEffect(() => {
    setEditName(user?.displayName || '');
  }, [user?.displayName]);

  useEffect(() => {
    setEditPhone(profilePhone || '');
  }, [profilePhone]);

  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrFullName, setAddrFullName] = useState('');
  const [addrPhone, setAddrPhone] = useState('');
  const [addrLine1, setAddrLine1] = useState('');
  const [addrLine2, setAddrLine2] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrState, setAddrState] = useState('');
  const [addrPostal, setAddrPostal] = useState('');
  const [savingAddr, setSavingAddr] = useState(false);

  if (!authReady) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <BackButton onClick={onBack} className="mb-6" />
        <div className="py-10 text-center text-sm text-[#6B655D]">
          Loading account state...
        </div>
      </div>
    );
  }

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      if (authMode === 'login') {
        await loginWithEmail(emailInput.trim(), passwordInput);
      } else if (authMode === 'register') {
        await registerWithEmail(nameInput.trim(), emailInput.trim(), passwordInput);
      } else {
        await resetPassword(emailInput.trim());
        setAuthMode('login');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      if (msg.includes('operation-not-allowed')) {
        setAuthError(
          'Email/Password provider is not yet enabled in Firebase Console > Authentication > Sign-in method. Use Google Sign-In below for immediate verified access, or enable Email/Password in Firebase Console.'
        );
      } else {
        setAuthError(msg);
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateCustomerProfile(editName || user?.displayName || 'Customer', editPhone);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAddr(true);
    try {
      await saveAddress({
        label: addrLabel,
        fullName: addrFullName,
        phone: addrPhone,
        line1: addrLine1,
        line2: addrLine2,
        city: addrCity,
        state: addrState,
        postalCode: addrPostal,
        country: 'India',
        isDefault: addresses.length === 0,
      });
      setAddrFullName('');
      setAddrPhone('');
      setAddrLine1('');
      setAddrLine2('');
      setAddrCity('');
      setAddrState('');
      setAddrPostal('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save address.', 'error');
    } finally {
      setSavingAddr(false);
    }
  };

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-12 sm:py-16">
        <BackButton
          onClick={() => {
            if (authMode !== 'login') {
              setAuthMode('login');
            } else {
              onBack();
            }
          }}
          className="mb-6"
        />
        <div className="bg-[#F1EDE4] border border-[#DED7CA] p-7 sm:p-10 space-y-6">
          <div>
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#7D612C]">
              ShopMate AI Membership
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl text-[#18181B] mt-1">
              {authMode === 'login'
                ? 'Sign In'
                : authMode === 'register'
                ? 'Create Account'
                : 'Reset Password'}
            </h1>
            <p className="text-sm text-[#6B655D] mt-1.5">
              Sync your bag, wishlist, saved Sheru outfits, delivery addresses, and order history.
            </p>
          </div>

          <button
            type="button"
            disabled={authLoading}
            onClick={() => void handleGoogleSignIn()}
            className="w-full py-3 bg-[#18181B] text-white text-xs uppercase tracking-[0.15em] hover:bg-[#3F3F46] transition-colors"
          >
            Continue with Google
          </button>

          <div className="relative flex items-center py-1">
            <div className="flex-1 border-t border-[#DED7CA]" />
            <span className="px-3 text-[11px] uppercase tracking-wider text-[#6B655D]">
              or via Email
            </span>
            <div className="flex-1 border-t border-[#DED7CA]" />
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            {authMode === 'register' && (
              <div>
                <label className="block text-xs uppercase tracking-[0.12em] text-[#6B655D] mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="Aarav Mehta"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D4CCB9]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs uppercase tracking-[0.12em] text-[#6B655D] mb-1">
                Email Address
              </label>
              <input
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D4CCB9]"
              />
            </div>

            {authMode !== 'reset' && (
              <div>
                <label className="block text-xs uppercase tracking-[0.12em] text-[#6B655D] mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D4CCB9]"
                />
              </div>
            )}

            {authError && (
              <p className="text-xs text-red-700 bg-white border border-red-200 p-3 leading-relaxed">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-3 border border-[#18181B] bg-white text-[#18181B] text-xs uppercase tracking-[0.15em] hover:bg-[#18181B] hover:text-white transition-colors"
            >
              {authLoading
                ? 'Processing...'
                : authMode === 'login'
                ? 'Sign In with Email'
                : authMode === 'register'
                ? 'Register Account'
                : 'Send Reset Link'}
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6B655D] pt-2 border-t border-[#DED7CA]">
            {authMode !== 'register' ? (
              <button type="button" onClick={() => setAuthMode('register')} className="hover:text-[#18181B] underline">
                New customer? Create account
              </button>
            ) : (
              <button type="button" onClick={() => setAuthMode('login')} className="hover:text-[#18181B] underline">
                Already registered? Sign in
              </button>
            )}

            {authMode !== 'reset' ? (
              <button type="button" onClick={() => setAuthMode('reset')} className="hover:text-[#18181B] underline">
                Forgot password?
              </button>
            ) : (
              <button type="button" onClick={() => setAuthMode('login')} className="hover:text-[#18181B] underline">
                Back to sign in
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-12 space-y-10">
      <div>
        <BackButton onClick={onBack} className="mb-5" />
        {/* Header */}
        <div className="border-b border-[#E5DFD3] pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.22em] text-[#7D612C] mb-1">
            Customer Profile
          </p>
          <h1 className="font-serif text-3xl sm:text-5xl font-semibold text-[#18181B]">
            Welcome, {user.displayName || user.email}
          </h1>
          <p className="text-sm text-[#6B655D] mt-1">
            {user.email} · {user.emailVerified ? 'Verified Account' : 'Email Verification Pending'}
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="px-4 py-2.5 bg-[#7D612C] text-white text-xs uppercase tracking-[0.14em] inline-flex items-center gap-2"
            >
              <Shield className="w-4 h-4" />
              <span>Admin Dashboard</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void logout()}
            className="px-4 py-2.5 border border-[#18181B] text-[#18181B] text-xs uppercase tracking-[0.14em] inline-flex items-center gap-2 hover:bg-[#18181B] hover:text-white transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
        </div>
      </div>

      {!user.emailVerified && (
        <div className="bg-[#F1EDE4] border border-[#A68446] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-sm text-[#18181B]">
            <strong>Verify your email to place orders & save addresses.</strong> Check your inbox for the verification link.
          </div>
          <div className="flex gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void resendVerificationEmail()}
              className="px-4 py-2 border border-[#18181B] text-xs uppercase tracking-wider"
            >
              Resend Link
            </button>
            <button
              type="button"
              onClick={() => void refreshAuthUser()}
              className="px-4 py-2 bg-[#18181B] text-white text-xs uppercase tracking-wider"
            >
              I Verified
            </button>
          </div>
        </div>
      )}

      {/* Quick Navigation Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('orders')}
          className="bg-[#F1EDE4] border border-[#DED7CA] p-5 text-left hover:border-[#18181B] transition-colors flex items-center justify-between"
        >
          <div>
            <p className="text-xs uppercase tracking-[0.14em] text-[#6B655D]">Orders</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-[#18181B] mt-1">
              {orders.length}
            </p>
          </div>
          <Package className="w-6 h-6 text-[#7D612C]" strokeWidth={1.5} />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('wishlist')}
          className="bg-[#F1EDE4] border border-[#DED7CA] p-5 text-left hover:border-[#18181B] transition-colors flex items-center justify-between"
        >
          <div>
            <p className="text-xs uppercase tracking-[0.14em] text-[#6B655D]">Wishlist Items</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-[#18181B] mt-1">
              {wishlistIds.length}
            </p>
          </div>
          <CheckCircle2 className="w-6 h-6 text-[#7D612C]" strokeWidth={1.5} />
        </button>

        <div className="bg-[#F1EDE4] border border-[#DED7CA] p-5 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.14em] text-[#6B655D]">Saved Addresses</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-[#18181B] mt-1">
              {addresses.length}
            </p>
          </div>
          <MapPin className="w-6 h-6 text-[#7D612C]" strokeWidth={1.5} />
        </div>
      </div>

      {/* Profile Details + Addresses */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 bg-[#F1EDE4] border border-[#DED7CA] p-6 space-y-5">
          <div className="flex items-center gap-2 border-b border-[#DED7CA] pb-3">
            <UserIcon className="w-4 h-4 text-[#7D612C]" />
            <h2 className="font-serif text-2xl text-[#18181B]">Personal Details</h2>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label className="block text-xs uppercase tracking-[0.12em] text-[#6B655D] mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D4CCB9]"
              />
            </div>

            <div>
              <label className="block text-xs uppercase tracking-[0.12em] text-[#6B655D] mb-1">
                Email Address
              </label>
              <input
                type="email"
                disabled
                value={user.email || ''}
                className="w-full px-3.5 py-2.5 text-sm bg-[#EFEAE0] border border-[#D4CCB9] text-[#6B655D]"
              />
            </div>

            <div>
              <label className="block text-xs uppercase tracking-[0.12em] text-[#6B655D] mb-1">
                Phone Number
              </label>
              <input
                type="tel"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                placeholder="+91 98XXXXXXXX"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D4CCB9]"
              />
            </div>

            <button
              type="submit"
              disabled={savingProfile || !user.emailVerified}
              className="w-full py-3 bg-[#18181B] text-white text-xs uppercase tracking-[0.15em] disabled:opacity-40"
            >
              {savingProfile ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-7 space-y-6">
          <div className="bg-[#F1EDE4] border border-[#DED7CA] p-6 space-y-5">
            <h2 className="font-serif text-2xl text-[#18181B] border-b border-[#DED7CA] pb-3">
              Saved Delivery Addresses
            </h2>

            {addresses.length === 0 ? (
              <p className="text-sm text-[#6B655D]">
                No saved addresses yet. Add one below for faster checkout.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {addresses.map((addr) => (
                  <div
                    key={addr.id}
                    className="bg-white border border-[#DED7CA] p-4 flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs uppercase tracking-[0.14em] font-semibold text-[#7D612C]">
                          {addr.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => void deleteAddress(addr.id)}
                          aria-label={`Delete ${addr.label} address`}
                          className="text-[#8E877D] hover:text-red-700"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-sm font-medium text-[#18181B] mt-1">{addr.fullName}</p>
                      <p className="text-xs text-[#6B655D] mt-0.5">
                        {addr.line1}
                        {addr.line2 ? `, ${addr.line2}` : ''}, {addr.city}, {addr.state} — {addr.postalCode}
                      </p>
                      <p className="text-xs font-mono text-[#6B655D] mt-1">{addr.phone}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleAddAddress} className="pt-4 border-t border-[#DED7CA] space-y-3">
              <h3 className="text-xs uppercase tracking-[0.16em] font-semibold text-[#18181B]">
                Add New Address
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={addrLabel}
                  onChange={(e) => setAddrLabel(e.target.value)}
                  placeholder="Label (Home / Office)"
                  className="px-3 py-2 text-sm bg-white border border-[#D4CCB9]"
                />
                <input
                  type="text"
                  required
                  value={addrFullName}
                  onChange={(e) => setAddrFullName(e.target.value)}
                  placeholder="Recipient Full Name"
                  className="px-3 py-2 text-sm bg-white border border-[#D4CCB9]"
                />
                <input
                  type="tel"
                  required
                  minLength={6}
                  value={addrPhone}
                  onChange={(e) => setAddrPhone(e.target.value)}
                  placeholder="Phone Number"
                  className="px-3 py-2 text-sm bg-white border border-[#D4CCB9]"
                />
              </div>
              <input
                type="text"
                required
                value={addrLine1}
                onChange={(e) => setAddrLine1(e.target.value)}
                placeholder="Street Address, Building / Flat"
                className="w-full px-3 py-2 text-sm bg-white border border-[#D4CCB9]"
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={addrCity}
                  onChange={(e) => setAddrCity(e.target.value)}
                  placeholder="City"
                  className="px-3 py-2 text-sm bg-white border border-[#D4CCB9]"
                />
                <input
                  type="text"
                  required
                  value={addrState}
                  onChange={(e) => setAddrState(e.target.value)}
                  placeholder="State"
                  className="px-3 py-2 text-sm bg-white border border-[#D4CCB9]"
                />
                <input
                  type="text"
                  required
                  value={addrPostal}
                  onChange={(e) => setAddrPostal(e.target.value)}
                  placeholder="PIN / Postal Code"
                  className="px-3 py-2 text-sm bg-white border border-[#D4CCB9]"
                />
              </div>
              <button
                type="submit"
                disabled={savingAddr || !user.emailVerified}
                className="px-5 py-2.5 bg-[#18181B] text-white text-xs uppercase tracking-[0.14em] disabled:opacity-40"
              >
                {savingAddr ? 'Saving...' : 'Save Address'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
