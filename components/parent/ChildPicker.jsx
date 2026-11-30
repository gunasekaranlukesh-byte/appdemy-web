'use client'
export default function ChildPicker({ kids, selected, onSelect }) {
  if (!kids || kids.length < 2) return null
  return (
    <div className="flex gap-2 mb-4 overflow-x-auto">
      {kids.map((c) => (
        <button
          key={c.id}
          onClick={() => onSelect(c.id)}
          className={`px-4 py-2 rounded-full text-sm font-medium border whitespace-nowrap ${
            selected?.id === c.id ? 'bg-brand-orange text-white border-brand-orange' : 'bg-white border-brand-grey'
          }`}
        >
          {c.name_en}
        </button>
      ))}
    </div>
  )
}
