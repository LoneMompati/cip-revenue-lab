import React from 'react';
import {account,featured} from './commercial.js';
import {sumRows} from './ledger.js';

export default function AccountPanel({rows,format,open,focused}) {
  const group=rows.filter(r=>r.account===account);
  const sums=sumRows(group);
  const teachingGaps=rows.filter(r=>r.scenario==='printed-invoice' && r.valueGap>0);
  const classified=teachingGaps.filter(r=>r.potential!=null).length;
  return <section className="accountPanel" aria-label="Repeated value gaps">
    <div><small>Teaching scenario · {teachingGaps.length.toLocaleString('en-US')} goods value gaps ({Math.round(100*teachingGaps.length/rows.length)}% of shipments)</small>
      <p>{classified.toLocaleString('en-US')} with a tax calculation · {(teachingGaps.length-classified).toLocaleString('en-US')} need classification</p>
      <h2>{account} · {group.length} natural honey declarations</h2>
      <p>{format(sums.potential)} potential additional tax on this account · {format(sums.recovered)} recovered · {format(sums.owed)} still owed</p>
      <p>Open a declaration to compare its reported value with the total printed on the matched FATURA invoice.</p>
    </div><div className="accountLinks">
      <a href={focused?'#screening':'#screening/account'}>{focused?'All shipments':'View '+group.length+' declarations'} ↗</a>
      {open && featured.map(id=><button key={id} onClick={()=>open(id)}>{id} · {format(group.find(r=>r.id===id).potential)} potential</button>)}
    </div>
  </section>
}
