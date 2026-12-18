export function seed(add) {
  function date(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0,10);
  }
  const ids = ['Maple Court', 'Harbour House', 'Cedar Row', 'Westfield'].map((name,i) =>
    add('properties', { name, address: ['18 Maple Street','42 Bay Road','7 Cedar Lane','91 West Avenue'][i], units: [4,3,2,1][i] }));
  const supplier = add('suppliers', { name: 'Blue River Mechanical', trade: 'Plumbing', phone: '555-0103' });
  ['Alex Brooks','Sam Lee','Jordan Reed','Chris Park','Avery Bell','Riley Hart','Casey West','Jess Lane'].forEach((name,i) =>
    {
      const lease = add('leases', { name, property: ids[i===7 ? 0 : i%4], unit: i===7 ? '103' : i < 4 ? '101' : '102', start: date(-180),
        end: date([12,21,45,89,110,127,164,204][i]), rent: 1400 + i * 75 });
      if (i < 7) add('payments', { lease, month: date(0).slice(0,7), date: date(0), amount: i===6 ? 700 : 1400+i*75, method: 'Transfer' });
    });
  add('expenses', { name: 'Boiler service', property: ids[0], date: date(0), supplier, amount: 325 });
  ['Repair kitchen faucet','Inspect fire alarms','Replace lobby lighting','Service heat pump','Paint entrance'].forEach((name,i) =>
    add('tasks', { name, property: ids[i%4], priority: i < 2 ? 'High' : 'Normal', status: i===1 ? 'In progress' : 'Open',
      due: date([-2,0,2,5,8][i]), supplier: i===0 ? supplier : '' }));
  add('assets', { name: 'Heat pump', property: ids[3], warranty: date(300), serial: 'HP-104' });
}
