import React from 'react';
import {account,featured} from './commercial.js';
import {sumRows} from './ledger.js';

export default function AccountPanel({rows,format,open,focused}) {
  const group=rows.filter(r=>r.account===account);
  const sums=sumRows(group);
  return <section className="accountPanel" aria-label="Repeated value gaps">
    <div><small>Commercial scenario · 2,400 of 6,000 shipments (40%)</small>
      <h2>{account} · {group.length} flagged food shipments</h2>
      <p>{format(sums.potential)} potential duty · {format(sums.recovered)} recovered · {format(sums.owed)} still owed</p>
      <p>Each shipment uses a FATURA total as the price of one lot. Quantities and account links are simulated.</p>
    </div><div className="accountLinks">
      <a href={focused?'#screening':'#screening/account'}>{focused?'All shipments':'View 12 declarations'} ↗</a>
      {open && featured.map(id=><button key={id} onClick={()=>open(id)}>{id} · {format(group.find(r=>r.id===id).potential)} potential</button>)}
    </div>
  </section>
}
