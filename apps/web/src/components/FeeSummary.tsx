import { formatMoney, paidShare, type FeeTotals } from '@echamps/shared';
import { plural } from '@/lib/format';

/** Сводка по взносам: собрано, ожидается, доля оплативших, разбивка участников. */
export function FeeSummary({ totals }: { totals: FeeTotals }) {
  const share = paidShare(totals);
  const total = Math.max(1, totals.participants);
  return (
    <>
      <div className="card summary-card">
        <div className="summary-card__top">
          <div>
            <div className="summary-card__big">{formatMoney(totals.collected)}</div>
            <div className="summary-card__caption">
              собрано из {formatMoney(totals.expected)}
            </div>
          </div>
          <div className="summary-card__share">
            <b>{Math.round(share * 100)}%</b>
            оплатили
          </div>
        </div>
        <div
          className="progress progress--split"
          role="img"
          aria-label={`Оплатили ${totals.paid}, не оплатили ${totals.unpaid}, бесплатно ${totals.free}`}
          style={{ height: 10, borderRadius: 5 }}
        >
          <div className="progress__bar" style={{ width: `${(totals.paid / total) * 100}%` }} />
          <div className="progress__bar progress__bar--warning" style={{ width: `${(totals.unpaid / total) * 100}%` }} />
          <div className="progress__bar" style={{ width: `${(totals.free / total) * 100}%`, background: 'var(--fill-strong)' }} />
        </div>
        <div className="legend">
          <span>
            <i className="stat__dot" style={{ background: 'var(--brand)' }} />
            Оплатили · {totals.paid}
          </span>
          <span>
            <i className="stat__dot" style={{ background: '#f0b44c' }} />
            Не оплатили · {totals.unpaid}
          </span>
          {totals.free > 0 && (
            <span>
              <i className="stat__dot" style={{ background: 'var(--fill-strong)' }} />
              Бесплатно · {totals.free}
            </span>
          )}
        </div>
      </div>
      <div className="stat-grid" style={{ marginTop: 10 }}>
        <div className="stat">
          <div className="stat__label">Участники</div>
          <div className="stat__value">{totals.participants}</div>
          <div className="stat__sub">активных заявок</div>
        </div>
        <div className="stat">
          <div className="stat__label">Ожидается</div>
          <div className="stat__value">{formatMoney(totals.outstanding)}</div>
          <div className="stat__sub">
            от {totals.unpaid} {plural(totals.unpaid, ['участника', 'участников', 'участников'])}
          </div>
        </div>
      </div>
    </>
  );
}
