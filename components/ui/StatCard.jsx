'use client'

const COLOR_CLASSES = {
  'brand-orange': { bg: 'bg-brand-orange/10', text: 'text-brand-orange' },
  'brand-clay': { bg: 'bg-brand-clay/10', text: 'text-brand-clay' },
  'brand-blue': { bg: 'bg-brand-blue/20', text: 'text-brand-granite' },
  'brand-granite': { bg: 'bg-brand-granite/10', text: 'text-brand-granite' },
  'green-600': { bg: 'bg-green-600/10', text: 'text-green-600' },
  'purple-600': { bg: 'bg-purple-600/10', text: 'text-purple-600' },
  'red-500': { bg: 'bg-red-500/10', text: 'text-red-500' },
}

export default function StatCard({ title, value, subtitle, icon: Icon, color = 'brand-orange', trend }) {
  return (
    <div className="bg-white rounded-xl border border-brand-grey p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-brand-clay font-medium">{title}</p>
          <p className="text-2xl font-bold text-brand-granite mt-1">{value}</p>
          {subtitle && <p className="text-xs text-brand-clay mt-1">{subtitle}</p>}
          {trend && (
            <p className={`text-xs font-medium mt-1 ${trend > 0 ? 'text-green-600' : 'text-red-500'}`}>
              {trend > 0 ? '+' : ''}{trend}% from last week
            </p>
          )}
        </div>
        {Icon && (
          <div className={`w-10 h-10 rounded-lg ${(COLOR_CLASSES[color] || COLOR_CLASSES['brand-orange']).bg} flex items-center justify-center`}>
            <Icon className={`w-5 h-5 ${(COLOR_CLASSES[color] || COLOR_CLASSES['brand-orange']).text}`} />
          </div>
        )}
      </div>
    </div>
  )
}
