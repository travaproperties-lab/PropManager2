// [label, input type or referenced collection, optional]
export const fields = {
  properties: {
    name: ['Property name'], address: ['Street address'], units: ['Total units', 'count']
  },
  leases: {
    name: ['Tenant name'], property: ['Property', 'properties'], unit: ['Unit'],
    email: ['Email', 'email', true], phone: ['Phone', 'tel', true],
    start: ['Lease start', 'date'], end: ['Lease end', 'date'], rent: ['Monthly rent ($)', 'money']
  },
  payments: {
    lease: ['Lease', 'leases'], month: ['Rent month', 'month'], amount: ['Payment ($)', 'money'],
    date: ['Received on', 'date'], method: ['Method', ['Transfer', 'Cheque', 'Cash', 'Other']]
  },
  expenses: {
    name: ['Expense'], property: ['Property', 'properties'], amount: ['Cost ($)', 'money'],
    date: ['Paid on', 'date'], supplier: ['Supplier', 'suppliers', true]
  },
  tasks: {
    name: ['Work order'], property: ['Property', 'properties'],
    due: ['Due date', 'date'], priority: ['Priority', ['Normal', 'High', 'Low']],
    status: ['Status', ['Open', 'In progress', 'Completed']], supplier: ['Supplier', 'suppliers', true]
  },
  suppliers: {
    name: ['Supplier name'], trade: ['Trade'], phone: ['Phone', 'tel'], email: ['Email', 'email', true]
  },
  assets: {
    name: ['Asset name'], property: ['Property', 'properties'], serial: ['Model or serial number', 'text', true],
    warranty: ['Warranty expiry', 'date', true], supplier: ['Supplier', 'suppliers', true]
  }
};
for (const group of Object.values(fields)) group.notes = ['Notes', 'textarea', true];

export const active = (lease, today) => lease.start <= today && lease.end >= today;
export const cents = amount => Math.round(Number(amount) * 100);
export function ledger(data, month) {
  return data.leases.filter(l => l.start.slice(0,7) <= month && l.end.slice(0,7) >= month)
    .map(lease => {
      const paid = data.payments.filter(p => p.lease === lease.id && p.month === month)
        .reduce((sum,p) => sum + cents(p.amount), 0);
      return { lease, paid, balance: cents(lease.rent) - paid };
    }).sort((a,b) => b.balance - a.balance);
}
export function checkLease(leases, capacity) {
  for (const lease of leases) {
    if (lease.end < lease.start) return 'Lease ends before it starts.';
    const concurrent = leases.filter(other => active(other, lease.start));
    if (concurrent.some(other => other !== lease && other.unit.toLowerCase() === lease.unit.toLowerCase()))
      return 'This unit already has a lease during those dates.';
    if (concurrent.length > capacity) return 'Overlapping leases exceed the number of units.';
  }
}
