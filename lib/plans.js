// Single source of truth for paid plans (amounts in paise).
export const PLANS = {
  monthly_99: { amount: 9900, currency: 'INR', months: 1, description: 'Monthly Plan - ₹99/month' },
  yearly_799: { amount: 79900, currency: 'INR', months: 12, description: 'Annual Plan - ₹799/year' },
  single_subject_29: { amount: 2900, currency: 'INR', months: 1, description: 'Single Subject - ₹29/month' },
}

export function expiryFor(plan, from = new Date()) {
  const d = new Date(from)
  d.setMonth(d.getMonth() + (PLANS[plan]?.months || 1))
  return d
}
