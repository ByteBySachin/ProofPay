export default function StatCard({
  title,
  amount,
  subtitle,
  icon: Icon,
  color = 'bg-blue-50 text-blue-600',
}) {
  return (
    <article className="pp-stat-card">
      <div className="flex items-start justify-between gap-3">
        <p className="pp-stat-label">{title}</p>

        <div className={`pp-stat-icon ${color}`}>
          <Icon size={20} />
        </div>
      </div>

      <h2 className="mt-4 pp-stat-value">
        {amount}
      </h2>

      <p className="mt-2 pp-stat-description">{subtitle}</p>
    </article>
  )
}
