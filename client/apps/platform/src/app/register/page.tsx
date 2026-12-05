'use client';

import React, { useState, Suspense, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import * as Icon from 'react-icons/pi';
import { useAuth } from '@/context/AuthContext';
import { gtagEvent } from '@/lib/gtag';
import { businessReturnPath, withBusinessReturnPath } from '@/lib/business-return-path';
import {
  validateEmail,
  validateStrongPassword,
  validateConfirmPassword,
  validateNigerianPhone,
  normalizePhone,
  getPasswordStrength,
} from 'commerce-core';

interface FormData {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  confirmPassword: string;
  phoneNumber: string;
  dateOfBirth: string;
  agreeTerms: boolean;
  agreeAge: boolean;
}

// Per-field validators: the single source for submit-time AND blur-time
// validation — an error appears as the customer leaves a bad field and
// disappears the moment the field becomes valid. Key order is also the
// focus order after a failed submit.
type RegisterFieldValidator = (f: FormData) => string | undefined;

function validateDateOfBirth(value: string): string | undefined {
  if (!value) return undefined; // optional field
  const birthDate = new Date(value);
  const today = new Date();
  const age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();

  let calculatedAge = age;
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    calculatedAge--;
  }

  if (birthDate > today) return 'Date of birth cannot be in the future';
  if (calculatedAge < 18) return 'You must be at least 18 years old';
  return undefined;
}

const FIELD_VALIDATORS: Partial<Record<keyof FormData, RegisterFieldValidator>> = {
  firstName: f => {
    if (!f.firstName.trim()) return 'First name is required';
    if (f.firstName.trim().length < 2) return 'First name must be at least 2 characters';
    if (f.firstName.length > 50) return 'First name cannot exceed 50 characters';
    return undefined;
  },
  lastName: f => {
    if (!f.lastName.trim()) return 'Last name is required';
    if (f.lastName.trim().length < 2) return 'Last name must be at least 2 characters';
    if (f.lastName.length > 50) return 'Last name cannot exceed 50 characters';
    return undefined;
  },
  email: f => validateEmail(f.email) ?? undefined,
  password: f => validateStrongPassword(f.password) ?? undefined,
  confirmPassword: f => validateConfirmPassword(f.password, f.confirmPassword) ?? undefined,
  phoneNumber: f => validateNigerianPhone(f.phoneNumber) ?? undefined,
  dateOfBirth: f => validateDateOfBirth(f.dateOfBirth),
  agreeAge: f => f.agreeAge ? undefined : 'You must confirm you are 18 or older',
  agreeTerms: f => f.agreeTerms ? undefined : 'You must agree to the terms and conditions',
};

/** Element id per field — used to focus the first invalid field on submit. */
const FIELD_ELEMENT_IDS: Partial<Record<keyof FormData, string>> = {
  firstName: 'firstName', lastName: 'lastName', email: 'email', password: 'password',
  confirmPassword: 'confirmPassword', phoneNumber: 'phoneNumber', dateOfBirth: 'dateOfBirth',
  agreeAge: 'agreeAge', agreeTerms: 'agreeTerms',
};

const RegisterPageContent = () => {
  const router = useRouter();
  const { register } = useAuth();
  const searchParams = useSearchParams();
  const businessReturn = businessReturnPath(searchParams.get('redirect'));
  const [referralCode, setReferralCode] = useState('');
  const [formData, setFormData] = useState<FormData>({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: '',
    phoneNumber: '',
    dateOfBirth: '',
    agreeTerms: false,
    agreeAge: false,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [generalError, setGeneralError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => {
    // Mirror to sessionStorage so a detour to /login and back does not lose it.
    const fromUrl = searchParams.get('ref');
    if (fromUrl) {
      sessionStorage.setItem('dh_referral_code', fromUrl.toUpperCase());
      setReferralCode(fromUrl.toUpperCase());
      return;
    }
    const stored = sessionStorage.getItem('dh_referral_code');
    if (stored) setReferralCode(stored);
  }, [searchParams]);

  const validateField = (name: keyof FormData, data: FormData): string | undefined =>
    FIELD_VALIDATORS[name]?.(data);

  const validateForm = () => {
    const newErrors: Record<string, string> = {};
    for (const key of Object.keys(FIELD_VALIDATORS) as Array<keyof FormData>) {
      const message = validateField(key, formData);
      if (message) newErrors[key] = message;
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGeneralError('');
    setSuccessMessage('');

    if (!validateForm()) {
      // Failed submit → focus the first invalid field instead of leaving the
      // customer guessing where the problem is.
      const invalidKeys = (Object.keys(FIELD_VALIDATORS) as Array<keyof FormData>)
        .filter(key => FIELD_VALIDATORS[key]?.(formData));
      const firstId = invalidKeys.length ? FIELD_ELEMENT_IDS[invalidKeys[0]] : undefined;
      if (firstId) {
        document.getElementById(firstId)?.focus();
        document.getElementById(firstId)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
      return;
    }

    setIsLoading(true);

    const result = await register({
      firstName:   formData.firstName.trim(),
      lastName:    formData.lastName.trim(),
      email:       formData.email.trim().toLowerCase(),
      password:    formData.password,
      agreeTerms:  formData.agreeTerms,
      agreeAge:    formData.agreeAge,
      ...(referralCode && { referralCode }),
      ...(formData.phoneNumber && { phoneNumber: normalizePhone(formData.phoneNumber) }),
      ...(formData.dateOfBirth && { dateOfBirth: formData.dateOfBirth }),
    });

    setIsLoading(false);

    if (!result.success) {
      setGeneralError(result.error || 'Registration failed. Please try again.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    gtagEvent('sign_up', { method: 'email' });

    sessionStorage.removeItem('dh_referral_code');

    if (result.requiresEmailVerification) {
      setSuccessMessage(
        'Account created! We sent a 6-digit verification code to your email. Enter it to activate your account.'
      );
      setTimeout(() => {
        router.push(withBusinessReturnPath(`/verify-email?email=${encodeURIComponent(formData.email)}`, businessReturn));
      }, 2500);
    } else {
      // Email pre-verified (rare) — go straight to account
      router.push(businessReturn || '/my-account');
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value, type, checked } = e.target;
    const next = { ...formData, [name]: type === 'checkbox' ? checked : value };
    setFormData(next);

    // Clear the error only once the edited value is actually valid — while it
    // is still invalid the message stays so the customer knows what's missing.
    const keysToRecheck = new Set<string>([name]);
    // confirmPassword's validity depends on password too.
    if (name === 'password' && errors.confirmPassword) keysToRecheck.add('confirmPassword');
    for (const key of keysToRecheck) {
      if (!errors[key]) continue;
      const message = validateField(key as keyof FormData, next);
      if (!message) {
        setErrors((prev) => {
          const newErrors = { ...prev };
          delete newErrors[key];
          return newErrors;
        });
      }
    }

    // Clear general error when user starts typing
    if (generalError) {
      setGeneralError('');
    }
  };

  // Inline validation on blur — only once something was typed, so a field the
  // customer merely tabbed through isn't scolded (empties are caught at submit).
  const handleBlurField = (name: keyof FormData) => {
    const validator = FIELD_VALIDATORS[name];
    if (!validator || name === 'agreeAge' || name === 'agreeTerms') return;
    if (!formData[name]) { // empty text field on blur: only flag if already errored
      if (errors[name]) {
        setErrors((prev) => {
          const newErrors = { ...prev };
          delete newErrors[name];
          return newErrors;
        });
      }
      return;
    }
    const message = validator(formData);
    if (message) setErrors((prev) => ({ ...prev, [name]: message }));
    else if (errors[name]) {
      setErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[name];
        return newErrors;
      });
    }
  };

  // Map shared getPasswordStrength (score/label) → the {level,color,percent} shape the UI expects
  const passwordStrength = (() => {
    if (!formData.password) return null;
    const { score, label } = getPasswordStrength(formData.password);
    const colors = ['bg-red-500', 'bg-orange-500', 'bg-yellow-500', 'bg-blue-500', 'bg-[#b20202]'];
    const percents = ['20%', '40%', '60%', '80%', '100%'];
    return { level: label, color: colors[score], percent: percents[score] };
  })();

  return (
    <>
      <div id="header" className="relative w-full bg-gray-50">
        <div className="container mx-auto px-4 py-8">
          <div className="flex items-center gap-2 text-sm text-gray-500 mb-2">
            <Link href="/" className="hover:text-gray-900 transition-colors">
              Home
            </Link>
            <Icon.PiCaretRight size={12} />
            <span className="text-gray-900">Create Account</span>
          </div>
          <h1 className="text-3xl font-bold text-gray-900">{businessReturn ? 'Create your business sign-in' : 'Create An Account'}</h1>
        </div>
      </div>

      <div className="register-block md:py-12 py-8">
        <div className="container">
          <div className="content-main flex gap-y-8 max-md:flex-col max-w-6xl mx-auto">
            {/* Left Side - Registration Form */}
            <div className="left w-full md:w-1/2 md:pr-12 md:border-r border-gray-200">
              <div className="mb-8">
                <h2 className="text-2xl font-bold text-gray-900 mb-2">Create Account</h2>
                <p className="text-gray-500">
                  {businessReturn ? 'Set up your DrinksHarbour login to continue to Business.' : 'Join DrinksHarbour and discover premium beverages from around the world'}
                </p>
              </div>

              {/* Success Message */}
              {successMessage && (
                <div role="status" className="mb-6 p-4 bg-green-50 border border-green-200 rounded-xl flex items-start gap-3">
                  <Icon.PiCheckCircle size={20} className="text-[#b20202] mt-0.5 flex-shrink-0" />
                  <p className="text-[#8b0000] text-sm">{successMessage}</p>
                </div>
              )}

              {/* Error Message */}
              {generalError && (
                <div role="alert" className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3">
                  <Icon.PiWarningCircle size={20} className="text-red-500 mt-0.5 flex-shrink-0" />
                  <p className="text-red-700 text-sm">{generalError}</p>
                </div>
              )}

              {referralCode && (
                <div className="mb-5 rounded-lg border border-[#b20202]/20 bg-[#b20202]/5 p-4">
                  <p className="text-sm font-semibold text-stone-800">
                    A friend gave you 2,000 loyalty points
                  </p>
                  <p className="mt-1 text-xs text-stone-600">
                    Awarded after you verify your email.
                  </p>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                {/* First Name & Last Name */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="firstName"
                      className="block text-sm font-medium text-gray-700 mb-1.5"
                    >
                      First Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      id="firstName"
                      name="firstName"
                      value={formData.firstName}
                      onChange={handleChange}
                      onBlur={() => handleBlurField('firstName')}
                      autoComplete="given-name"
                      placeholder="John"
                      maxLength={50}
                      required
                      aria-invalid={errors.firstName ? true : undefined}
                      aria-describedby={errors.firstName ? 'firstName-error' : undefined}
                      className={`w-full px-4 py-3 rounded-lg border ${
                        errors.firstName
                          ? 'border-red-300 focus:ring-red-500'
                          : 'border-gray-300 focus:ring-[#b20202]'
                      } focus:outline-none focus:ring-2 focus:border-transparent transition-all`}
                    />
                    {errors.firstName && (
                      <p id="firstName-error" role="alert" className="mt-1.5 text-sm text-red-500 flex items-center gap-1">
                        <Icon.PiWarning size={14} />
                        {errors.firstName}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="lastName"
                      className="block text-sm font-medium text-gray-700 mb-1.5"
                    >
                      Last Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      id="lastName"
                      name="lastName"
                      value={formData.lastName}
                      onChange={handleChange}
                      onBlur={() => handleBlurField('lastName')}
                      autoComplete="family-name"
                      placeholder="Doe"
                      maxLength={50}
                      required
                      aria-invalid={errors.lastName ? true : undefined}
                      aria-describedby={errors.lastName ? 'lastName-error' : undefined}
                      className={`w-full px-4 py-3 rounded-lg border ${
                        errors.lastName
                          ? 'border-red-300 focus:ring-red-500'
                          : 'border-gray-300 focus:ring-[#b20202]'
                      } focus:outline-none focus:ring-2 focus:border-transparent transition-all`}
                    />
                    {errors.lastName && (
                      <p id="lastName-error" role="alert" className="mt-1.5 text-sm text-red-500 flex items-center gap-1">
                        <Icon.PiWarning size={14} />
                        {errors.lastName}
                      </p>
                    )}
                  </div>
                </div>

                {/* Email */}
                <div>
                  <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1.5">
                    Email Address <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="email"
                      inputMode="email"
                      id="email"
                      name="email"
                      value={formData.email}
                      onChange={handleChange}
                      onBlur={() => handleBlurField('email')}
                      placeholder="john.doe@example.com"
                      autoComplete="email"
                      required
                      aria-invalid={errors.email ? true : undefined}
                      aria-describedby={errors.email ? 'email-error' : undefined}
                      className={`w-full px-4 py-3 pr-12 rounded-lg border ${
                        errors.email
                          ? 'border-red-300 focus:ring-red-500'
                          : 'border-gray-300 focus:ring-[#b20202]'
                      } focus:outline-none focus:ring-2 focus:border-transparent transition-all`}
                    />
                    <Icon.PiEnvelope
                      size={18}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400"
                    />
                  </div>
                  {errors.email && (
                    <p id="email-error" role="alert" className="mt-1.5 text-sm text-red-500 flex items-center gap-1">
                      <Icon.PiWarning size={14} />
                      {errors.email}
                    </p>
                  )}
                </div>

                {/* Phone Number */}
                <div>
                  <label
                    htmlFor="phoneNumber"
                    className="block text-sm font-medium text-gray-700 mb-1.5"
                  >
                    Phone Number <span className="text-gray-400 text-xs">(Optional)</span>
                  </label>
                  <div className="relative">
                    <input
                      type="tel"
                      inputMode="tel"
                      id="phoneNumber"
                      name="phoneNumber"
                      value={formData.phoneNumber}
                      onChange={handleChange}
                      onBlur={() => handleBlurField('phoneNumber')}
                      placeholder="e.g. 07035609301"
                      autoComplete="tel"
                      aria-invalid={errors.phoneNumber ? true : undefined}
                      aria-describedby={errors.phoneNumber ? 'phoneNumber-error' : undefined}
                      className={`w-full px-4 py-3 pr-12 rounded-lg border ${
                        errors.phoneNumber
                          ? 'border-red-300 focus:ring-red-500'
                          : 'border-gray-300 focus:ring-[#b20202]'
                      } focus:outline-none focus:ring-2 focus:border-transparent transition-all`}
                    />
                    <Icon.PiPhone
                      size={18}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400"
                    />
                  </div>
                  {errors.phoneNumber && (
                    <p id="phoneNumber-error" role="alert" className="mt-1.5 text-sm text-red-500 flex items-center gap-1">
                      <Icon.PiWarning size={14} />
                      {errors.phoneNumber}
                    </p>
                  )}
                  {!errors.phoneNumber && !formData.phoneNumber && (
                    <p className="mt-1 text-xs text-gray-400">
                      Nigerian format: 07035609301 or +2347035609301
                    </p>
                  )}
                </div>

                {/* Date of Birth */}
                <div>
                  <label
                    htmlFor="dateOfBirth"
                    className="block text-sm font-medium text-gray-700 mb-1.5"
                  >
                    Date of Birth <span className="text-gray-400 text-xs">(Optional)</span>
                  </label>
                  <div className="relative">
                    <input
                      type="date"
                      id="dateOfBirth"
                      name="dateOfBirth"
                      value={formData.dateOfBirth}
                      onChange={handleChange}
                      onBlur={() => handleBlurField('dateOfBirth')}
                      autoComplete="bday"
                      max={
                        new Date(Date.now() - 18 * 365.25 * 24 * 60 * 60 * 1000)
                          .toISOString()
                          .split('T')[0]
                      }
                      aria-invalid={errors.dateOfBirth ? true : undefined}
                      aria-describedby={errors.dateOfBirth ? 'dateOfBirth-error' : undefined}
                      className={`w-full px-4 py-3 pr-12 rounded-lg border ${
                        errors.dateOfBirth
                          ? 'border-red-300 focus:ring-red-500'
                          : 'border-gray-300 focus:ring-[#b20202]'
                      } focus:outline-none focus:ring-2 focus:border-transparent transition-all`}
                    />
                    <Icon.PiCalendar
                      size={18}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
                    />
                  </div>
                  {errors.dateOfBirth && (
                    <p id="dateOfBirth-error" role="alert" className="mt-1.5 text-sm text-red-500 flex items-center gap-1">
                      <Icon.PiWarning size={14} />
                      {errors.dateOfBirth}
                    </p>
                  )}
                  {!errors.dateOfBirth && (
                    <p className="mt-1 text-xs text-gray-500">
                      Helps with faster age verification for alcohol purchases
                    </p>
                  )}
                </div>

                {/* Password */}
                <div>
                  <label
                    htmlFor="password"
                    className="block text-sm font-medium text-gray-700 mb-1.5"
                  >
                    Password <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      id="password"
                      name="password"
                      value={formData.password}
                      onChange={handleChange}
                      onBlur={() => handleBlurField('password')}
                      placeholder="Create a strong password"
                      autoComplete="new-password"
                      required
                      aria-invalid={errors.password ? true : undefined}
                      aria-describedby={errors.password ? 'password-error' : undefined}
                      className={`w-full px-4 py-3 pr-12 rounded-lg border ${
                        errors.password
                          ? 'border-red-300 focus:ring-red-500'
                          : 'border-gray-300 focus:ring-[#b20202]'
                      } focus:outline-none focus:ring-2 focus:border-transparent transition-all`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                      tabIndex={-1}
                    >
                      {showPassword ? <Icon.PiEyeSlash size={20} /> : <Icon.PiEye size={20} />}
                    </button>
                  </div>

                  {/* Password Strength Indicator */}
                  {formData.password && passwordStrength && (
                    <div className="mt-2">
                      <div className="flex items-center gap-2 mb-1">
                        <div className="flex-1 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all duration-300 ${passwordStrength.color}`}
                            style={{ width: passwordStrength.percent }}
                          />
                        </div>
                        <span
                          className={`text-xs font-medium ${
                            passwordStrength.level === 'Weak'
                              ? 'text-red-500'
                              : passwordStrength.level === 'Fair'
                              ? 'text-yellow-500'
                              : passwordStrength.level === 'Good'
                              ? 'text-blue-500'
                              : 'text-[#b20202]'
                          }`}
                        >
                          {passwordStrength.level}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500">
                        Use 8+ characters with uppercase, lowercase, numbers & symbols
                      </p>
                    </div>
                  )}

                  {errors.password && (
                    <p id="password-error" role="alert" className="mt-1.5 text-sm text-red-500 flex items-center gap-1">
                      <Icon.PiWarning size={14} />
                      {errors.password}
                    </p>
                  )}
                </div>

                {/* Confirm Password */}
                <div>
                  <label
                    htmlFor="confirmPassword"
                    className="block text-sm font-medium text-gray-700 mb-1.5"
                  >
                    Confirm Password <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      id="confirmPassword"
                      name="confirmPassword"
                      value={formData.confirmPassword}
                      onChange={handleChange}
                      onBlur={() => handleBlurField('confirmPassword')}
                      placeholder="Confirm your password"
                      autoComplete="new-password"
                      required
                      aria-invalid={errors.confirmPassword ? true : undefined}
                      aria-describedby={errors.confirmPassword ? 'confirmPassword-error' : undefined}
                      className={`w-full px-4 py-3 pr-12 rounded-lg border ${
                        errors.confirmPassword
                          ? 'border-red-300 focus:ring-red-500'
                          : formData.confirmPassword && formData.password === formData.confirmPassword
                          ? 'border-[#b20202] focus:ring-[#b20202]'
                          : 'border-gray-300 focus:ring-[#b20202]'
                      } focus:outline-none focus:ring-2 focus:border-transparent transition-all`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                      tabIndex={-1}
                    >
                      {showConfirmPassword ? (
                        <Icon.PiEyeSlash size={20} />
                      ) : (
                        <Icon.PiEye size={20} />
                      )}
                    </button>
                  </div>
                  {errors.confirmPassword && (
                    <p id="confirmPassword-error" role="alert" className="mt-1.5 text-sm text-red-500 flex items-center gap-1">
                      <Icon.PiWarning size={14} />
                      {errors.confirmPassword}
                    </p>
                  )}
                  {!errors.confirmPassword &&
                    formData.confirmPassword &&
                    formData.password === formData.confirmPassword && (
                      <p className="mt-1.5 text-sm text-[#b20202] flex items-center gap-1">
                        <Icon.PiCheckCircle size={14} />
                        Passwords match
                      </p>
                    )}
                </div>

                {/* Terms and Age Verification */}
                <div className="space-y-3 pt-2 border-t border-gray-200">
                  {/* Age Confirmation */}
                  <div>
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        id="agreeAge"
                        name="agreeAge"
                        checked={formData.agreeAge}
                        onChange={handleChange}
                        required
                        aria-invalid={errors.agreeAge ? true : undefined}
                        aria-describedby={errors.agreeAge ? 'agreeAge-error' : undefined}
                        className="w-4 h-4 mt-1 rounded border-gray-300 text-[#b20202] focus:ring-[#b20202] cursor-pointer"
                      />
                      <label
                        htmlFor="agreeAge"
                        className="text-sm text-gray-700 cursor-pointer leading-relaxed select-none"
                      >
                        I confirm that I am{' '}
                        <span className="font-semibold text-gray-900">18 years or older</span> and
                        agree to the age verification requirements for purchasing alcoholic
                        beverages
                      </label>
                    </div>
                    {errors.agreeAge && (
                      <p id="agreeAge-error" role="alert" className="mt-1.5 ml-7 text-sm text-red-500 flex items-center gap-1">
                        <Icon.PiWarning size={14} />
                        {errors.agreeAge}
                      </p>
                    )}
                  </div>

                  {/* Terms & Privacy */}
                  <div>
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        id="agreeTerms"
                        name="agreeTerms"
                        checked={formData.agreeTerms}
                        onChange={handleChange}
                        required
                        aria-invalid={errors.agreeTerms ? true : undefined}
                        aria-describedby={errors.agreeTerms ? 'agreeTerms-error' : undefined}
                        className="w-4 h-4 mt-1 rounded border-gray-300 text-[#b20202] focus:ring-[#b20202] cursor-pointer"
                      />
                      <label
                        htmlFor="agreeTerms"
                        className="text-sm text-gray-700 cursor-pointer leading-relaxed select-none"
                      >
                        I agree to the{' '}
                        <Link
                          href="/terms"
                          className="text-[#b20202] hover:underline font-medium"
                          target="_blank"
                        >
                          Terms of Service
                        </Link>
                        ,{' '}
                        <Link
                          href="/privacy"
                          className="text-[#b20202] hover:underline font-medium"
                          target="_blank"
                        >
                          Privacy Policy
                        </Link>
                        , and{' '}
                        <Link
                          href="/age-policy"
                          className="text-[#b20202] hover:underline font-medium"
                          target="_blank"
                        >
                          Age Verification Policy
                        </Link>
                      </label>
                    </div>
                    {errors.agreeTerms && (
                      <p id="agreeTerms-error" role="alert" className="mt-1.5 ml-7 text-sm text-red-500 flex items-center gap-1">
                        <Icon.PiWarning size={14} />
                        {errors.agreeTerms}
                      </p>
                    )}
                  </div>
                </div>

                {/* Submit Button */}
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-3.5 px-6 bg-[#b20202] text-white font-semibold rounded-lg hover:bg-[#8b0000] active:bg-[#6b0000] transition-colors disabled:bg-[#b20202] disabled:cursor-not-allowed flex items-center justify-center gap-2 mt-6 shadow-sm"
                >
                  {isLoading ? (
                    <>
                      <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Creating Account...
                    </>
                  ) : (
                    <>
                      <Icon.PiUserPlus size={20} />
                      Create Account
                    </>
                  )}
                </button>
              </form>

              {/* Login Link */}
              <div className="mt-8 text-center">
                <p className="text-gray-600 text-sm">
                  Already have an account?{' '}
                  <Link href={withBusinessReturnPath("/login", businessReturn)} className="text-[#b20202] hover:underline font-medium">
                    Sign in
                  </Link>
                </p>
              </div>
            </div>

            {/* Right Side - Benefits */}
            <div className="right w-full md:w-1/2 md:pl-12 flex items-center">
              <div className="text-content">
                <div className="mb-8">
                  <h2 className="text-2xl font-bold text-gray-900 mb-4">Join Our Community</h2>
                  <p className="text-gray-600 leading-relaxed">
                    Create an account to unlock exclusive features and enjoy a personalized
                    shopping experience with DrinksHarbour.
                  </p>
                </div>

                <div className="space-y-4 mb-8">
                  <div className="flex items-start gap-4 p-4 bg-gray-50 rounded-xl hover:bg-gray-100 transition-colors">
                    <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center flex-shrink-0">
                      <Icon.PiShoppingCart size={20} className="text-[#b20202]" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-gray-900 mb-1">Easy Ordering</h3>
                      <p className="text-gray-600 text-sm">
                        Quick checkout with saved preferences and addresses
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-4 p-4 bg-gray-50 rounded-xl hover:bg-gray-100 transition-colors">
                    <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center flex-shrink-0">
                      <Icon.PiHeart size={20} className="text-[#b20202]" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-gray-900 mb-1">Wishlist & Favorites</h3>
                      <p className="text-gray-600 text-sm">
                        Save your favorite wines, spirits, and beverages
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-4 p-4 bg-gray-50 rounded-xl hover:bg-gray-100 transition-colors">
                    <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center flex-shrink-0">
                      <Icon.PiClock size={20} className="text-[#b20202]" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-gray-900 mb-1">Order Tracking</h3>
                      <p className="text-gray-600 text-sm">
                        Track your orders from checkout to delivery
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-4 p-4 bg-gray-50 rounded-xl hover:bg-gray-100 transition-colors">
                    <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center flex-shrink-0">
                      <Icon.PiGift size={20} className="text-[#b20202]" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-gray-900 mb-1">Exclusive Offers</h3>
                      <p className="text-gray-600 text-sm">
                        Get access to member-only deals and promotions
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-4 p-4 bg-gray-50 rounded-xl hover:bg-gray-100 transition-colors">
                    <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center flex-shrink-0">
                      <Icon.PiStar size={20} className="text-[#b20202]" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-gray-900 mb-1">Age Verification</h3>
                      <p className="text-gray-600 text-sm">
                        Quick verification for repeated purchases
                      </p>
                    </div>
                  </div>
                </div>

                <div className="p-5 bg-red-50 rounded-xl border border-red-200">
                  <div className="flex items-start gap-3">
                    <Icon.PiShieldCheck size={24} className="text-[#b20202] flex-shrink-0 mt-0.5" />
                    <div>
                      <h3 className="font-semibold text-red-800 mb-1">Secure & Private</h3>
                      <p className="text-[#8b0000] text-sm">
                        Your personal information is protected with industry-standard security
                        measures. We never share your data with third parties.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-stone-50" />}>
      <RegisterPageContent />
    </Suspense>
  );
}