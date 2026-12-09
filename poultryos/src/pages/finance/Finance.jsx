import { useRef, useState } from 'react';
import { LuPlus, LuArrowLeftRight, LuPrinter, LuDownload } from 'react-icons/lu';
import { useApp } from '../../context/AppContext.jsx';
import { useScope } from '../../hooks/useScope.js';
import { Button, Card, EmptyState, PageHeader, StatCard, StatGrid, useTabs } from '../../components/common/ui.jsx';
import { DataTable } from '../../components/tables/DataTable.jsx';
import { BarChart, DonutChart, timeBuckets } from '../../components/charts/Charts.jsx';
import { Resource } from '../../features/Resource.jsx';
import { ListEditor } from '../../features/ListEditor.jsx';
import { LedgerTable } from '../../features/trade.jsx';
import { PaymentModal } from '../../features/documents.jsx';
import { accountOptions, farmOptions, flockOptions, nameOf } from '../../features/options.js';
import { col, dateCol, moneyCol, numCol, pctCol, strongCol, badgeCol } from '../../features/columns.jsx';
import { useNavigate } from '../../lib/router.jsx';
import * as C from '../../services/calculations.js';
import { CHART_COLORS } from '../../constants/index.js';
import { fmtDate, today, diffDays } from '../../utils/date.js';
import { groupBy, money, moneyShort, pct, sum } from '../../utils/format.js';
import { download, printElement, toCSV } from '../../utils/export.js';

const totalsBy = (lines) => Object.entries(groupBy(lines, (x) => x.category)).map(([name, l]) => ({ name, value: sum(l, (x) => x.amount) })).sort((a, b) => b.value - a.value);
const topFive = (list) => (list.length <= 5 ? list : [...list.slice(0, 4), { name: 'Other', value: sum(list.slice(4), (x) => x.value) }]);

export function ProfitStatement({ pl, subtitle }) {
  const { db } = useApp();
  const ref = useRef(null);
  const income = totalsBy(pl.income);
  const expense = totalsBy(pl.expense);
  const csv = () => download(`profit-and-loss-${today()}.csv`, toCSV(['Section', 'Account', 'Amount'], [...income.map((x) => ['Income', x.name, Math.round(x.value)]), ['Income', 'Total income', Math.round(pl.revenue)], ...expense.map((x) => ['Expense', x.name, Math.round(x.value)]), ['Expense', 'Total expenses', Math.round(pl.expenses)], ['Result', 'Net profit', Math.round(pl.profit)]]));
  const section = (title, rows, total) => (
    <>
      <tr><th colSpan={2} className="pt-4 pb-1 text-start text-[0.8rem] font-semibold text-muted uppercase">{title}</th></tr>
      {rows.map((r) => <tr key={r.name} className="border-b border-line"><td className="py-1.5">{r.name}</td><td className="tnum py-1.5 text-end">{money(r.value)}</td></tr>)}
      {!rows.length && <tr><td className="py-1.5 text-muted">None in period</td><td /></tr>}
      <tr className="font-semibold"><td className="py-2">Total {title.toLowerCase()}</td><td className="tnum py-2 text-end">{money(total)}</td></tr>
    </>
  );
  return (
    <Card title="Profit and loss statement" subtitle={subtitle} action={<div className="flex gap-2"><Button size="sm" icon={LuDownload} onClick={csv}>Export CSV</Button><Button size="sm" icon={LuPrinter} onClick={() => printElement(ref.current)}>Print</Button></div>}>
      <div ref={ref}>
        <p className="print-only hidden font-bold">{db.company.name} · Profit and loss · {subtitle} · DEMO DATA</p>
        <table className="w-full max-w-2xl">
          <tbody>
            {section('Income', income, pl.revenue)}
            {section('Expenses', expense, pl.expenses)}
            <tr className="border-t-2 border-ink text-[1.1rem] font-bold"><td className="py-2.5">Net {pl.profit >= 0 ? 'profit' : 'loss'}</td><td className={`tnum py-2.5 text-end ${pl.profit < 0 ? 'text-danger-ink' : 'text-success-ink'}`} data-testid="net-profit">{money(pl.profit)}</td></tr>
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export function Finance() {
  const { db, range, farmId, level } = useApp();
  const { byFarm, byDate, farms } = useScope();
  const navigate = useNavigate();
  const [partyKind, setPartyKind] = useState('customer');
  const [partyId, setPartyId] = useState('');
  const [pay, setPay] = useState(null);
  const [tab, tabs] = useTabs([['dashboard', 'Overview'], ['income', 'Income'], ['expenses', 'Expenses'], ['categories', 'Categories'], ['cashbook', 'Cashbook'], ['accounts', 'Bank accounts'], ['receivable', 'Receivable'], ['payable', 'Payable'], ['ledgers', 'Ledgers'], ['transactions', 'Transactions'], ['pnl', 'Profit & loss'], ['farms', 'Farm profit'], ['flocks', 'Flock profit']]);
  const manage = level('finance') >= 2;
  const pl = C.profitAndLoss(db, farmId, range);
  const b = timeBuckets(range);
  const receivable = db.customers.map((c) => ({ ...c, balance: C.partyBalance(db, 'customer', c) }));
  const payable = db.suppliers.map((c) => ({ ...c, balance: C.partyBalance(db, 'supplier', c) }));
  const cash = C.cashEntries(db);
  const cashIn = byDate(cash);
  const flocks = C.lookup(db, 'flocks');
  const farmName = (id) => (id ? nameOf(db, 'farms', id) : 'Unassigned');
  const subtitle = `${farmId === 'all' ? 'All farms' : farms[0]?.name} · ${fmtDate(range.from)} – ${fmtDate(range.to)}`;

  const entryFields = (categories, flock) => [
    { name: 'date', label: 'Date', type: 'date', maxDate: today() },
    { name: 'category', label: 'Category', type: 'select', options: categories },
    { name: 'amount', label: 'Amount', type: 'number', min: 1 },
    { name: 'accountId', label: flock ? 'Paid from account' : 'Received into', type: 'select', options: accountOptions(db) },
    { name: 'farmId', label: 'Farm', type: 'select', options: farmOptions(db) },
    flock && { name: 'flockId', label: 'Batch', type: 'select', required: false, options: (v) => flockOptions(db, (f) => !v.farmId || f.farmId === v.farmId) },
    { name: 'description', label: 'Description', full: true },
  ].filter(Boolean);
  const entryDefaults = () => ({ date: today(), category: '', amount: '', accountId: db.accounts[0]?.id, farmId: farmId === 'all' ? '' : farmId, flockId: '', description: '' });

  const party = db[`${partyKind}s`].find((p) => p.id === partyId) || db[`${partyKind}s`][0];
  const running = (accountList) => {
    let balance = sum(accountList, (a) => a.opening) + sum(cash.filter((e) => e.date < range.from && accountList.some((a) => a.id === e.accountId)), (e) => e.inflow - e.outflow);
    return cashIn.filter((e) => accountList.some((a) => a.id === e.accountId)).map((e) => ({ ...e, balance: (balance += e.inflow - e.outflow) })).reverse();
  };
  const farmRows = db.farms.map((f) => ({ id: f.id, name: f.name, ...C.profitAndLoss(db, f.id, range) }));
  const flockRows = byFarm(db.flocks).map((f) => ({ ...f, e: C.flockEconomics(db, f) }));
  const balances = (list, kind) => (
    <DataTable exportName={`accounts-${kind === 'customer' ? 'receivable' : 'payable'}`} rows={list.filter((p) => Math.abs(p.balance) > 0.5)} initialSort={{ key: 'Outstanding', dir: 'desc' }}
      actions={(r) => manage && r.balance > 0 && <Button size="sm" onClick={() => setPay({ kind: kind === 'customer' ? 'sales' : 'purchases', party: r })}>{kind === 'customer' ? 'Receive' : 'Pay'}</Button>}
      columns={[strongCol(kind === 'customer' ? 'Customer' : 'Supplier', (r) => r.name), col('Phone', (r) => r.phone), numCol('Oldest unpaid (days)', (r) => {
        const open = db[kind === 'customer' ? 'sales' : 'purchases'].filter((d) => d[`${kind}Id`] === r.id && d.status !== 'Order' && C.docTotals(db, d).balance > 0.5).map((d) => d.date).sort()[0];
        return open ? diffDays(today(), open) : NaN;
      }), moneyCol('Outstanding', (r) => r.balance)]} />
  );

  return (
    <div className="animate-in space-y-4">
      <PageHeader title="Finance & Accounting" description="Income, costs, cash, balances and profitability from recorded transactions." crumbs={[['Finance & Accounting']]}
        actions={manage && <><Button icon={LuPlus} onClick={() => navigate('/finance?tab=income&new=incomes')}>Record income</Button><Button variant="primary" icon={LuPlus} onClick={() => navigate('/finance?tab=expenses&new=expenses')}>Record expense</Button></>} />
      <StatGrid>
        <StatCard label="Total Revenue" value={moneyShort(pl.revenue)} />
        <StatCard label="Total Expenses" value={moneyShort(pl.expenses)} tone="warning" />
        <StatCard label="Net Profit" value={moneyShort(pl.profit)} tone={pl.profit < 0 ? 'danger' : 'primary'} hint={pl.revenue ? `${pct((pl.profit / pl.revenue) * 100)} margin` : ''} />
        <StatCard label="Cash and bank" value={moneyShort(sum(db.accounts, (a) => C.accountBalance(db, a)))} hint="Current balance" />
        <StatCard label="Accounts receivable" value={moneyShort(sum(receivable, (r) => r.balance))} to="/finance?tab=receivable" />
        <StatCard label="Accounts payable" value={moneyShort(sum(payable, (r) => r.balance))} tone="warning" to="/finance?tab=payable" />
      </StatGrid>
      <p className="text-[0.82rem] text-muted">Basis: sales are income on invoice date; feed, medicine and vaccines are expensed when used; chicks at placement. Purchases of stock show in the cashbook and payables, not directly as expense.</p>
      {tabs}
      {tab === 'dashboard' && <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Revenue versus expenses" className="xl:col-span-2"><BarChart labels={b.labels} format={money} series={[{ name: 'Revenue', data: b.sum(pl.income, (x) => x.amount) }, { name: 'Expenses', color: CHART_COLORS[2], data: b.sum(pl.expense, (x) => x.amount) }]} /></Card>
        <Card title="Income by source"><DonutChart centerLabel="Income" format={moneyShort} data={topFive(totalsBy(pl.income).filter((x) => x.value > 0))} /></Card>
        <Card title="Expenses by category"><DonutChart centerLabel="Expenses" format={moneyShort} data={topFive(totalsBy(pl.expense))} /></Card>
      </div>}
      {tab === 'income' && <>
        <DataTable exportName="income" rows={pl.income} filters={[{ label: 'Source', get: (r) => r.category }]} columns={[dateCol(), col('Source', (r) => r.category), col('Description', (r) => r.text), col('Farm', (r) => farmName(r.farmId)), moneyCol('Amount', (r) => r.amount)]} />
        <h2 className="text-[1.05rem] font-semibold">Other income entries</h2>
        <p className="text-muted">Sales income comes from invoices. Record anything else here.</p>
        <Resource module="finance" collection="incomes" singular="income entry" autoKey="incomes" rows={byDate(byFarm(db.incomes)).sort((a, c) => c.date.localeCompare(a.date))} label={(r) => r.description || 'income'}
          fields={entryFields(db.settings.lists.incomeCategories, false)} defaults={entryDefaults}
          columns={[dateCol(), strongCol('Description', (r) => r.description), col('Category', (r) => r.category), col('Farm', (r) => farmName(r.farmId)), col('Account', (r) => nameOf(db, 'accounts', r.accountId)), moneyCol('Amount', (r) => r.amount)]} />
      </>}
      {tab === 'expenses' && <>
        <h2 className="text-[1.05rem] font-semibold">Direct expense entries</h2>
        <Resource module="finance" collection="expenses" singular="expense" autoKey="expenses" rows={byDate(byFarm(db.expenses)).sort((a, c) => c.date.localeCompare(a.date))} label={(r) => r.description || 'expense'}
          fields={entryFields(db.settings.lists.expenseCategories, true)} defaults={entryDefaults} filters={[{ label: 'Category', get: (r) => r.category }]}
          columns={[dateCol(), strongCol('Description', (r) => r.description), col('Category', (r) => r.category), col('Farm', (r) => farmName(r.farmId)), col('Batch', (r) => flocks[r.flockId]?.batchId || '—'), col('Account', (r) => nameOf(db, 'accounts', r.accountId)), moneyCol('Amount', (r) => r.amount)]} />
        <h2 className="text-[1.05rem] font-semibold">All expenses, including those posted by other modules</h2>
        <DataTable exportName="all-expenses" rows={pl.expense} filters={[{ label: 'Category', get: (r) => r.category }]} columns={[dateCol(), col('Category', (r) => r.category), col('Description', (r) => r.text || '—'), col('Farm', (r) => farmName(r.farmId)), moneyCol('Amount', (r) => r.amount)]} />
      </>}
      {tab === 'categories' && <div className="grid gap-4 xl:grid-cols-2">
        <ListEditor title="Expense categories" listKey="expenseCategories" module="finance" locked={['Chick purchases', 'Feed expenses', 'Medicine expenses', 'Vaccination', 'Employee salaries', 'Maintenance', 'Packaging', 'Miscellaneous']} inUse={(v) => db.expenses.some((e) => e.category === v)} hint="System categories are posted automatically and cannot be changed." />
        <ListEditor title="Income categories" listKey="incomeCategories" module="finance" inUse={(v) => db.incomes.some((e) => e.category === v)} />
      </div>}
      {tab === 'cashbook' && <>
        {db.accounts.filter((a) => a.type === 'Cash').length ? <DataTable exportName="cashbook" title="Cashbook" rows={running(db.accounts.filter((a) => a.type === 'Cash'))} caption="Cash accounts only, company-wide, with running balance."
          columns={[dateCol(), col('Particulars', (r) => r.text), col('Account', (r) => nameOf(db, 'accounts', r.accountId)), moneyCol('Cash in', (r) => r.inflow), moneyCol('Cash out', (r) => r.outflow), moneyCol('Balance', (r) => r.balance)]} /> : <EmptyState title="No cash account" message="Add an account of type Cash under Bank accounts." />}
      </>}
      {tab === 'accounts' && <>
        <Resource module="finance" collection="accounts" singular="account"
          fields={[{ name: 'name', label: 'Account name' }, { name: 'type', label: 'Type', type: 'select', options: ['Bank', 'Cash'] }, { name: 'number', label: 'Account number (masked)', required: false }, { name: 'opening', label: 'Opening balance', type: 'number', required: false, min: -1e12 }]}
          defaults={{ name: '', type: 'Bank', number: '', opening: 0 }} toolbar={manage && db.accounts.length > 1 && <Button size="sm" icon={LuArrowLeftRight} onClick={() => navigate('/finance?tab=accounts&new=transfers')}>Transfer funds</Button>}
          columns={[strongCol('Account', (r) => r.name), col('Type', (r) => r.type), col('Number', (r) => r.number || '—'), moneyCol('Opening', (r) => r.opening), moneyCol('Current balance', (r) => C.accountBalance(db, r))]} />
        <h2 className="text-[1.05rem] font-semibold">Fund transfers</h2>
        <Resource module="finance" collection="transfers" singular="transfer" autoKey="transfers" rows={[...db.transfers].sort((a, c) => c.date.localeCompare(a.date))} label={() => 'transfer'}
          fields={[{ name: 'date', label: 'Date', type: 'date', maxDate: today() }, { name: 'amount', label: 'Amount', type: 'number', min: 1 }, { name: 'fromId', label: 'From account', type: 'select', options: accountOptions(db) }, { name: 'toId', label: 'To account', type: 'select', options: accountOptions(db) }, { name: 'note', label: 'Note', full: true, required: false }]}
          defaults={{ date: today(), amount: '', fromId: '', toId: '', note: '' }} rule={(v) => (v.fromId === v.toId ? { toId: 'Choose a different account' } : {})}
          columns={[dateCol(), strongCol('From', (r) => nameOf(db, 'accounts', r.fromId)), col('To', (r) => nameOf(db, 'accounts', r.toId)), moneyCol('Amount', (r) => r.amount), col('Note', (r) => r.note)]} />
        <h2 className="text-[1.05rem] font-semibold">Account statement</h2>
        <DataTable exportName="account-statement" rows={running(db.accounts)} filters={[{ label: 'Account', get: (r) => nameOf(db, 'accounts', r.accountId) }]} columns={[dateCol(), col('Account', (r) => nameOf(db, 'accounts', r.accountId)), col('Particulars', (r) => r.text), moneyCol('In', (r) => r.inflow), moneyCol('Out', (r) => r.outflow)]} />
      </>}
      {tab === 'receivable' && balances(receivable, 'customer')}
      {tab === 'payable' && balances(payable, 'supplier')}
      {tab === 'ledgers' && <>
        <div className="flex flex-wrap gap-2">
          <select className="input w-auto!" value={partyKind} onChange={(e) => { setPartyKind(e.target.value); setPartyId(''); }} aria-label="Ledger type"><option value="customer">Customer ledger</option><option value="supplier">Supplier ledger</option></select>
          <select className="input w-auto! max-w-full" value={party?.id || ''} onChange={(e) => setPartyId(e.target.value)} aria-label="Party">{db[`${partyKind}s`].map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        </div>
        {party ? <LedgerTable key={party.id} rows={C.partyLedger(db, partyKind, party)} name={party.name} /> : <EmptyState title="No parties yet" />}
      </>}
      {tab === 'transactions' && <DataTable exportName="transactions" rows={[...cashIn].reverse()} pageSize={15} caption="Every movement of money across all accounts."
        filters={[{ label: 'Direction', get: (r) => (r.inflow ? 'Money in' : 'Money out') }]}
        columns={[dateCol(), col('Particulars', (r) => r.text), col('Account', (r) => nameOf(db, 'accounts', r.accountId)), moneyCol('In', (r) => r.inflow), moneyCol('Out', (r) => r.outflow)]} />}
      {tab === 'pnl' && <ProfitStatement pl={pl} subtitle={subtitle} />}
      {tab === 'farms' && <>
        <Card title="Farm-wise profitability"><BarChart labels={farmRows.map((f) => nameOf(db, 'farms', f.id, 'code'))} format={money} series={[{ name: 'Revenue', data: farmRows.map((f) => f.revenue) }, { name: 'Expenses', color: CHART_COLORS[2], data: farmRows.map((f) => f.expenses) }, { name: 'Profit', color: CHART_COLORS[1], data: farmRows.map((f) => f.profit) }]} /></Card>
        <DataTable exportName="farm-profitability" rows={farmRows} columns={[strongCol('Farm', (r) => r.name), moneyCol('Revenue', (r) => r.revenue), moneyCol('Expenses', (r) => r.expenses), moneyCol('Profit', (r) => r.profit), pctCol('Margin', (r) => (r.revenue ? (r.profit / r.revenue) * 100 : NaN))]} />
      </>}
      {tab === 'flocks' && <DataTable exportName="flock-profitability" rows={flockRows} onRowClick={(r) => navigate(`/flocks/${r.id}?tab=profit`)} caption="Lifetime to date (not date-filtered). Egg value = eggs collected × average realised price. Running batches have incomplete revenue."
        columns={[strongCol('Batch', (r) => r.batchId), col('Type', (r) => r.type), badgeCol('Status', (r) => r.status), moneyCol('Bird sales', (r) => r.e.birdRevenue), moneyCol('Egg value', (r) => r.e.eggValue), moneyCol('Direct cost', (r) => r.e.cost), moneyCol('Profit / loss', (r) => r.e.profit)]} />}
      {pay && <PaymentModal kind={pay.kind} party={pay.party} onClose={() => setPay(null)} />}
    </div>
  );
}
