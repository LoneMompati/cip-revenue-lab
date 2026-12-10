import React,{useEffect,useMemo,useRef,useState,useSyncExternalStore} from 'react';
import {createRoot} from 'react-dom/client';
import shipments from '../data/shipments.json';
import {baseCase,applyAction,balance,sumRows,statusText,parsePayment} from './ledger.js';
import InvoiceEvidence from './InvoiceEvidence.jsx';
import {queues,screeningQueue,screeningReason} from './ledger.js';
import references from '../data/invoice-references.json';
import declarations from '../data/matching-declarations.json';
import {indexInvoices,matchDeclaration,matchLabels} from './matching.js';
import ReferenceMatch from './ReferenceMatch.jsx';
import ExecutiveOverview from './ExecutiveOverview.jsx';
import {contributingRows,measures} from './executive.js';
import {getEvents,subscribe,postEvent,sharedAcrossTabs} from './browserLedger.js';
import {exchangeSource,exchangeQuotes} from './tax.js';
import {caseHistory} from './history.js';
import './style.css';
import {commercialRegister,account} from './commercial.js';
import AccountPanel from './AccountPanel.jsx';

// The public register starts here. Vite includes the prepared JSON in the build.
// The browser indexes invoice numbers once, matches shipments and creates opening
// balances. The separate seven examples never enter the 6,000-row totals.
const index=indexInvoices(shipments,references);
const batchRecords=commercialRegister(shipments.map(shipment=>matchDeclaration(shipment,index)));
const shipmentIds=new Set(shipments.map(shipment=>shipment.id));
const indexedCount=Object.keys(references).length;
const matchingRecords=declarations.map(d=>{
  const row=baseCase(matchDeclaration(d,index));
  return (d.openingEvents??[]).reduce(applyAction,row);
});
const count = n => n.toLocaleString('en-US');
const amountFormatters=Object.fromEntries(['BWP','USD','EUR'].map(currency=>[
  currency,new Intl.NumberFormat('en-US',{style:'currency',currency,currencyDisplay:'code'})
]));
const format=(cents,currency='BWP')=> cents==null?'—':amountFormatters[currency].format(cents/100);
const quote=currency=>(exchangeQuotes[currency]/10000).toFixed(4);
function invoiceAmount(evidence) {
  if (!evidence) return '—';
  if (!evidence.checked || evidence.read==null || !evidence.currency) return 'Check document';
  return new Intl.NumberFormat('en-US', {
    style:'currency', currency:evidence.currency, currencyDisplay:'code'
  }).format(evidence.read / 100);
}
const fields=[['potential','Potential tax to recover','Customs duty and import VAT'],['assessed','Tax assessed by officers','Confirmed additional import tax'],['recovered','Cash recovered','Payments against additional tax'],['owed','Still owed','Assessed tax less payments']];
const sorts={assessed:r=>r.assessed??-1,owed:r=>balance(r)??-1,potential:r=>r.potential??-1,valueGap:r=>r.valueGap??-Infinity,declared:r=>r.declared};
function Status({row}){return <span className={'status '+row.status}><i/>{statusText[row.status]}</span>}
function Modal({title,onClose,children}){
  const ref=useRef(null);
  useEffect(()=>{const d=ref.current;d.showModal();return ()=>d.close()},[]);
  return <dialog ref={ref} aria-label={title} onCancel={e=>{e.preventDefault();onClose()}} onClick={e=>{if(e.target===ref.current){const b=ref.current.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)onClose()}}}>
    <header className="dialoghead"><strong>{title}</strong><button aria-label="Close dialog" onClick={onClose}>Close ×</button></header>{children}</dialog>;
}
function Sources(){return <div className="dialogbody"><h2>Where the records come from</h2>
  <p>The 6,000 shipment IDs and commodity types come from Ziya’s <a href="https://www.kaggle.com/datasets/ziya07/cross-border-trade-and-customs-delay-dataset">Cross-Border Trade &amp; Customs Delay Dataset</a> (CC0). For the 2,400 teaching cases, CIP supplies a lower declaration value so an officer can follow a discrepancy from the printed invoice through to payment.</p>
  <p>The 6,000 distinct invoice excerpts come from the <a href="https://www.kaggle.com/datasets/mibrahimm/fatura-dataset">FATURA Kaggle dataset</a> used in the invoice project. Mahmoud Limam, Marwa Dhiaf and Yousri Kessentini created the generated invoices. The total line is enlarged for reading. Each page extract preserves selected invoice fields in their original positions and omits identity and contact details. <a href="https://zenodo.org/records/8261508">Original release</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</p>
  <p>The datasets have no common transaction ID. The first 48 pilot pairings illustrate review and collection. The other 5,952 shipments each receive one unused invoice selected in repeatable hash order. During preparation the available printed reference is copied to a simulated declaration field. The register then looks that field up across the full invoice index. A missing or duplicate reference holds the case for review. The pairings and their results do not measure real underpayment.</p>
  <p>Where a total is labelled, Tesseract reads the printed line. The amount and currency must agree with the annotation before CIP uses the figure. Missing totals, uncertain reads and ambiguous currencies go to an officer. CIP converts the declaration and the matched invoice into pula using the <a href={exchangeSource}>Bank of Botswana rates for 30 October 2026</a>. One pula buys USD {quote('USD')} or EUR {quote('EUR')}. Divide the source amount by its quote to get pula. EUR invoices awaiting confirmation stay in the currency queue.</p>
  <p>The teaching scenario assumes the declaration and matched invoice cover the same goods and quantity. CIP uses the printed payable total once per declaration. The 40% share describes the chosen goods-value discrepancies. A monetary tax estimate also needs a commodity classification and origin.</p>
  <p>The 12 Account HV01 declarations and 117 other food shipments use a coursework classification of US-origin natural honey. Each of the 117 has an opening assessment linked to its invoice, with the amount received recorded in thebe. The invoice supplies the printed total. The scenario supplies the classification, origin, and collection history. Each case shows the rates, freight, insurance and tax calculations in pula.</p>
  <p>Invoice matching searches FATURA’s annotated NUMBER field. The simulated declarations supply their own references and USD values. A missing, unknown or duplicate reference stops the comparison. This view reports its own cases separately from shipment screening.</p>
  <p>Account aliases, original tax payments, assessments and collection entries are simulated. Changes are saved in this browser. Worked examples use a separate set of declarations.</p></div>}
function ImportTaxCalculation({row}) {
  const {tariff,declaredTax,invoiceTax}=row;
  return <section className="duty-breakdown" aria-label="Import tax calculation">
    <h3>Import tax calculation <small>Botswana pula</small></h3>
    {tariff ? <>
      <p className="tax-context"><strong>{tariff.goods} · HS {tariff.hs}</strong><br/>
        The October 2026 exercise assumes origin in the {tariff.origin} and the general tariff. Customs duty is {tariff.dutyPercent}% of the goods value. Import VAT is {tariff.vatPercent}% of the VAT base.
      </p>
      <table className="tax-calculation"><thead><tr><th scope="col">Tax component</th><th scope="col">Declaration</th><th scope="col">Invoice</th></tr></thead>
        <tbody>{[['Customs value used for tax','customsValue'],['Customs duty','duty'],['Value used for VAT','vatBase'],['Import VAT','vat'],['Total import tax','total']].map(([label,key])=>
          <tr key={key}><th scope="row">{label}</th><td>{format(declaredTax?.[key])}</td><td>{format(invoiceTax?.[key])}</td></tr>
        )}</tbody>
      </table>
      <p className="note">For tax, the customs value is rounded to the nearest pula. Exactly 50 thebe rounds down. The VAT base includes that customs value, duty, {format(tariff.freight)} freight and {format(tariff.insurance)} insurance. The same charges apply on each side. The exercise assumes zero other charges.</p>
      <p className="tax-sources"><a href={tariff.customsSource} target="_blank" rel="noreferrer">Customs Act · s 338 ↗</a><a href={tariff.tariffSource} target="_blank" rel="noreferrer">BURS tariff · 0409.00 ↗</a><a href={tariff.vatSource} target="_blank" rel="noreferrer">VAT Act 2026 · ss 7 and 30 ↗</a></p>
      {invoiceTax && <p className="note">Additional customs duty {format(Math.max(0,invoiceTax.duty-declaredTax.duty))} + additional VAT {format(Math.max(0,invoiceTax.vat-declaredTax.vat))}.</p>}
      {row.potential!=null && <p className="difference duty-result">Potential additional tax to recover <strong>{format(row.potential)}</strong></p>}
    </> : <p className="note">The commodity classification and origin still need checking. CIP can show the goods value gap when the invoice is comparable. The tax amounts stay blank until the rate and tax basis are established.</p>}
  </section>;
}
function historyDescription(action,row) {
  switch (action.type) {
    case 'confirm_fx': return row.fx.reference+' confirmed · converted invoice '+format(row.converted);
    case 'reconcile_usd_receipt': return 'Prior receipt '+format(action.sourceUsdCents,'USD')+' awaits reconciliation against the revalued balance';
    case 'receive': return 'Payment received '+format(action.cents)+(action.sourceUsdCents?' · originally recorded as '+format(action.sourceUsdCents,'USD'):'');
    case 'assess': return 'Additional import tax assessed '+format(row.potential);
    case 'refer': return 'Referred for '+queues[screeningQueue(row)].toLowerCase().replace('check ','')+' review';
    case 'clear': return 'Review closed with no additional tax';
    default: return 'Unrecognised entry';
  }
}
function CaseDetail({row,history,opening,post}){
  const [amount,setAmount]=useState(''),[message,setMessage]=useState('');
  const e=row.evidence,owed=balance(row);
  const posting=useRef(false);
  async function save(action,success){
    if(posting.current) return;
    posting.current=true;
    try { await post(action); setMessage(success); if(action.type==='receive') setAmount(''); }
    catch(error){setMessage(error.message || 'Could not save the entry. Try again.')}
    finally {posting.current=false}
  }
  function record(){
    const cents=parsePayment(amount);
    if(!cents || cents>owed){setMessage('Enter a positive payment up to '+format(owed)+', using up to two decimal places.');return;}
    save({type:'receive',cents},'Recorded '+format(cents)+' against this assessment.');
  }
  return <div className="dialogbody"><div className="detailtitle"><div><small>{row.account??'Unpaired shipment'} · {row.commodity}</small><h2>{row.id}</h2></div><Status row={row}/></div>
    {row.id==='SIM-001' && <p className="note">In this exercise the declaration lists goods worth USD 215.39. Open the printed invoice to check the difference.</p>}
    <div className="comparison">
      <div><small>Declared goods value</small><b>{format(row.declared,'USD')}</b><span>{format(row.declaredBwp)}</span></div>
      <div><small>Printed invoice total</small><b>{invoiceAmount(e)}</b><span>{row.invoiceBwp==null?'BWP equivalent pending':format(row.invoiceBwp)}</span></div>
    </div>
    {e && <InvoiceEvidence evidence={e}/>}
    {row.match && <details className="history"><summary>How CIP matched the invoice · {matchLabels[row.match.status]}</summary><ReferenceMatch row={row}/></details>}
    <p className="note">{screeningReason(row)}</p>
    <p className="exchange-source">1 BWP = USD {quote('USD')} · EUR {quote('EUR')} · <a href={exchangeSource} target="_blank" rel="noreferrer">Bank of Botswana, 30 Oct 2026 ↗</a></p>
    {row.fx && e?.checked && row.match?.status==='matched' && <section className="fx"><strong>{row.fx.reference}</strong><p>1 BWP = {quote(row.fx.from)} {row.fx.from}. {row.converted==null?'Confirm the rate before comparing the amounts.':'This rate was confirmed for the comparison.'}</p>
      {['check','referred'].includes(row.status) && <button onClick={()=>save({type:'confirm_fx'},'Exchange rate confirmed. Review the goods value gap in pula.')}>Confirm exchange rate</button>}
      {row.converted!=null && <p>Converted invoice total <b>{format(row.converted)}</b></p>}
    </section>}
    {row.valueGap!=null && <p className="difference">Goods value gap · invoice less declaration <strong>{format(row.valueGap)}{row.valueGapUsd!=null && <small>{format(row.valueGapUsd,'USD')}</small>}</strong></p>}
    <ImportTaxCalculation row={row}/>
    <section className="duty-breakdown" aria-label="Collection status">
      <h3>Assessment and collection <small>Botswana pula</small></h3>
      <dl>
        <div><dt>Additional tax confirmed by officer</dt><dd>{row.assessed==null?'Unassessed':format(row.assessed)}</dd></div>
        <div><dt>Cash recovered</dt><dd className="green">{format(row.recovered)}</dd></div>
        <div><dt>Assessed tax still owed</dt><dd className={owed>0?'red':''}>{format(owed)}</dd></div>
      </dl>
    </section>
    {(e || row.match) && <details className="history"><summary>Assessment and payment history</summary><ol>
      {opening.original!=null && <li>Opening entry · import tax paid on declaration {format(opening.original)}</li>}
      {opening.assessed>0 && <li>Opening entry · additional tax assessed {format(opening.assessed)}</li>}
      {opening.assessed===0 && <li>Opening entry · no additional tax due</li>}
      {opening.recovered>0 && <li>Opening entry · payment received {format(opening.recovered)}</li>}
      {history.map((action,i)=><li key={i}>{historyDescription(action,row)}</li>)}
    </ol></details>}
    {row.status==='check' && <button className="primary" onClick={()=>save({type:'refer'},'Referral recorded. The case remains unassessed.')}>{screeningQueue(row)==='currency'?'Refer for currency review':screeningQueue(row)==='match'?'Refer for reference review':'Refer for document review'}</button>}
    {row.status==='review' && <div className="actions"><button className="primary" onClick={()=>save({type:'assess'},'Additional import tax assessed.')}>Assess {format(row.potential)}</button><button onClick={()=>save({type:'clear'},'Review closed with no additional tax.')}>Close with no additional tax</button></div>}
    {owed>0 && <form onSubmit={ev=>{ev.preventDefault();record()}}><label>Payment received (BWP)<input inputMode="decimal" value={amount} placeholder="0.00" onChange={ev=>setAmount(ev.target.value)}/></label><button className="primary">Record payment</button></form>}
    <p role="status" className="message">{message}</p>
    {shipmentIds.has(row.id) && <a href="#executive">View executive totals ↗</a>}</div>
}
function RegisterTable({rows,matching,open}) {
  return <div className="scroll" tabIndex="0" aria-label="Scrollable declaration register">
    <table className="register"><thead><tr>
      {['Declaration / account','Stage','Additional tax assessed','Cash recovered','Still owed','Declared goods value','Printed invoice total','Goods value gap','Customs duty paid','Import VAT paid','Total tax paid on declaration','Potential additional tax to recover'].map(label=><th scope="col" key={label}>{label}</th>)}
    </tr></thead><tbody>{rows.map(row=>{
      const owed=balance(row);
      return <tr key={row.id}>
        <td><button className="case" onClick={()=>open(row.id)}>{row.id} ↗</button><small>{matching?row.label:(row.account??'—')+' · '+row.commodity}</small></td>
        <td><Status row={row}/><small>{matchLabels[row.match.status]}</small></td>
        <td>{format(row.assessed)}</td>
        <td className={row.recovered>0?'green':''}>{format(row.recovered)}</td>
        <td className={owed>0?'red':''}>{format(owed)}</td>
        <td>{format(row.declaredBwp)}<small>{format(row.declared,'USD')} declared</small></td>
        <td>{row.evidence
          ? <button className="invoice-link" aria-label={'View printed invoice for '+row.id} onClick={()=>open(row.id)}>{invoiceAmount(row.evidence)} ↗</button>
          : '—'}{row.invoiceBwp!=null && <small>{format(row.invoiceBwp)}</small>}</td>
        <td>{format(row.valueGap)}</td>
        <td>{format(row.declaredTax?.duty)}{row.tariff && <small>{row.tariff.dutyPercent}%</small>}</td>
        <td>{format(row.declaredTax?.vat)}{row.tariff && <small>{row.tariff.vatPercent}%</small>}</td>
        <td>{format(row.original)}</td>
        <td className={row.potential>0?'potential-amount':''}>{format(row.potential)}</td>
      </tr>;
    })}</tbody></table>
  </div>;
}
function RecoveryView({matching,executive,measure,focused}){
  const records=matching?matchingRecords:batchRecords;
  const linked=records.filter(r=>r.evidence).length;
  const visibleQueues=Object.entries(queues);
  const queueCounts=useMemo(()=>{
    const counts={};
    for(const r of records){const key=screeningQueue(r);counts[key]=(counts[key]??0)+1;}
    return counts;
  },[records]);
  const events=useSyncExternalStore(subscribe,getEvents);
  const [queue,setQueue]=useState('all'),[minimum,setMinimum]=useState(''),[stage,setStage]=useState('all'),[query,setQuery]=useState(''),[sort,setSort]=useState(matching?'id':focused?'potential':measure?'owed':'assessed'),[page,setPage]=useState(0),[selected,setSelected]=useState(()=>{const id=new URLSearchParams(window.location.search).get('shipment');return !focused && !executive && !measure && !matching && shipmentIds.has(id)?id:null}),[sources,setSources]=useState(false);
  const registerHeading=useRef(null);
  // Replay only the actions saved for this scenario. The register and executive
  // page share these rows, so a payment changes both views without another import.
  const rows=useMemo(()=>records.map(r=>caseHistory(r,events).reduce(applyAction,r)),[events,records]);
  const collectionStages=useMemo(()=>{
    const totals={paid:0,partial:0,unpaid:0};
    for(const row of rows) if(Object.hasOwn(totals,row.status)) totals[row.status]++;
    return totals;
  },[rows]);
  const filtered=useMemo(()=>{
    const term=query.trim().toLowerCase();
    return contributingRows(rows,measure).filter(r=>(!focused||r.account===account)&&(queue==='all'||screeningQueue(r)===queue)&&(!Number(minimum)||(r.potential??0)>=Math.round(Number(minimum)*100))&&(stage==='all'||r.status===stage)&&(!term||[r.id,r.commodity,r.account,r.invoiceRef,r.label].some(s=>s?.toLowerCase().includes(term))))
      .sort((a,b)=>sort==='id'?a.id.localeCompare(b.id):sorts[sort](b)-sorts[sort](a)||a.id.localeCompare(b.id));
  },[rows,focused,measure,queue,minimum,stage,query,sort]);
  const sums=sumRows(filtered),hasComparison=filtered.some(r=>r.potential!=null),hasAssessment=filtered.some(r=>r.assessed!=null),size=12,last=Math.max(0,Math.ceil(filtered.length/size)-1),current=Math.min(page,last);
  const active=selected?rows.find(r=>r.id===selected):null;
  function change(set,value){set(value);setPage(0)}
  function openCollectionStage(key){
    setStage(key);setQueue('all');setQuery('');setMinimum('');setSort('assessed');setPage(0);
    registerHeading.current?.focus();
  }
  function post(action){
    return postEvent(records.find(r=>r.id===selected),action);
  }
  return <><header className="mast"><div className="brand"><b className="mark">CIP</b><span>Customs Intelligence Platform</span></div><button onClick={()=>setSources(true)}>Data sources ↗</button></header>
  <main><nav aria-label="Recovery views" className="viewnav"><a href="#executive" aria-current={executive?'page':undefined}>Executive overview</a><a href="#screening" aria-current={!executive&&!matching?'page':undefined}>Shipment screening</a><a href="#invoice-matching" aria-current={matching?'page':undefined}>Worked examples</a></nav>{executive ? <ExecutiveOverview rows={rows} format={format} shared={sharedAcrossTabs}/> : <><header className="pagehead"><div><p className="overline">DECLARATION REVIEW</p><h1>{matching?'Invoice matching':'Revenue recovery'}</h1><p>{matching?'Find the supporting invoice, check the currency and follow any additional import tax.':'Compare the declared value with the printed invoice and follow additional import tax from assessment to payment.'}</p></div><div className="coverage"><small>Unique invoice matches</small><strong>{count(linked)} <span>/ {records.length.toLocaleString()}</span></strong><small>{matching?'simulated declarations':'shipments screened'}</small></div></header>
  {!matching && !measure && <AccountPanel rows={rows} format={format} open={setSelected} focused={focused}/>}
  {!matching && !measure && !focused && <section className="collection-summary" aria-label="Collection stages">
    <div><h2>Assessed declarations</h2><div className="stage-links">{Object.entries(collectionStages).map(([key,n])=><button key={key} aria-pressed={stage===key} onClick={()=>openCollectionStage(key)}><span className={'status '+key}><i/>{statusText[key]}</span><strong>{count(n)}</strong></button>)}</div></div>
    <p className="matchintro">Currency check <button className="case" onClick={()=>setSelected('SHP008851')}>SHP008851 ↗</button></p>
  </section>}
  {matching && <p className="matchintro">Search covers {count(indexedCount)} FATURA invoices with a printed reference among {count(shipments.length)} documents. The seven training declarations have their own totals. Start with <button className="case" onClick={()=>setSelected('SIM-001')}>SIM-001 ↗</button> to trace an underpayment.</p>}
  {measure && <div className="measure-context"><a href="#executive">← Executive overview</a><strong>{measures.find(m=>m.key===measure).label} · contributing declarations</strong><a href="#screening">Show all shipments</a></div>}
  {!measure && !focused && <section className="screening" aria-label="Screening outcomes"><div className="screenhead"><h2>Screening outcomes</h2><small>Whole batch · select a queue to open its declarations</small></div>
    <div className="queues">{[['all','All screened'],...visibleQueues].map(([key,label])=><button key={key} aria-pressed={queue===key} onClick={()=>{setQueue(key);setStage('all');setQuery('');setMinimum('');setPage(0);setSort(key==='gap'?'valueGap':key==='all'&&!matching?'assessed':'owed')}}><span>{label}</span><b>{count(key==='all'?records.length:(queueCounts[key]??0))}</b></button>)}</div>
  </section>}
  <section aria-label="Totals for filtered declarations" className="metrics">{fields.map(([key,label,note])=><article key={key} className={key}><small>{label}</small><strong>{format((key==='potential'?hasComparison:key==='recovered'||hasAssessment)?sums[key]:null)}</strong><span>{note}</span></article>)}</section>
  <section className="work"><div className="workhead"><div><h2 ref={registerHeading} tabIndex="-1">Recovery register</h2><p>Select a printed invoice total to see the document. Tax and balances are in Botswana pula.</p></div><span className="unit">BWP · 30 Oct 2026 rates</span></div>
  <div className="tools"><label>Search<input type="search" placeholder={matching?"Declaration or invoice reference":"Shipment, invoice reference or account"} value={query} onChange={e=>change(setQuery,e.target.value)}/></label>
  <label>Minimum tax to recover (BWP)<input type="number" min="0" step="0.01" placeholder="Any amount" value={minimum} onChange={e=>change(setMinimum,e.target.value.startsWith('-')?'':e.target.value)}/></label>
  <label>Stage<select aria-label="Stage" value={stage} onChange={e=>change(setStage,e.target.value)}><option value="all">All stages</option>{Object.entries(statusText).filter(([k])=>k!=='unlinked').map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
  <label>Sort by<select aria-label="Sort by" value={sort} onChange={e=>change(setSort,e.target.value)}><option value="id">Declaration ID</option><option value="assessed">Highest assessment</option><option value="owed">Highest balance</option><option value="potential">Most tax to recover</option><option value="valueGap">Largest goods value gap</option><option value="declared">Declared value</option></select></label></div>
  <RegisterTable rows={filtered.slice(current*size,(current+1)*size)} matching={matching} open={setSelected}/>
  {!filtered.length && <p className="empty">No declarations match these filters. <button onClick={()=>{setQuery('');setStage('all');setQueue('all');setMinimum('');setPage(0)}}>Clear filters</button></p>}
  <div className="pager"><small>{filtered.length?current*size+1:0}–{Math.min((current+1)*size,filtered.length)} of {filtered.length.toLocaleString()} declarations</small><div><button disabled={!current} onClick={()=>setPage(current-1)}>Previous</button><button disabled={current===last} onClick={()=>setPage(current+1)}>Next</button></div></div></section>
  <footer>The goods value gap is the invoice value in pula less the declared value in pula. Potential additional tax is duty and VAT on the invoice, less duty and VAT already paid, with a minimum of zero. Cash recovered counts payments on an assessment. The balance becomes payable after assessment. A dash means the amount is still undetermined.</footer></>}</main>
  {active&&<Modal title="Declaration details" onClose={()=>{setSelected(null);if(location.search)window.history.replaceState(null,"",location.pathname+location.hash)}}><CaseDetail key={active.id} row={active} opening={records.find(r=>r.id===active.id)} history={caseHistory(records.find(r=>r.id===active.id),events)} post={post}/></Modal>}
  {sources&&<Modal title="Data and calculations" onClose={()=>setSources(false)}><Sources/></Modal>}</>
}
function App(){
  const route=()=>window.location.hash.slice(1);
  const [path,setPath]=useState(route);
  useEffect(()=>{const changed=()=>setPath(route());window.addEventListener('hashchange',changed);return ()=>window.removeEventListener('hashchange',changed)},[]);
  const [view,key]=path.split('/');
  const measure=view==='screening' && measures.some(m=>m.key===key) ? key : null;
  return <RecoveryView key={path} focused={path==='screening/account'} matching={view==='invoice-matching'} executive={view==='executive'} measure={measure}/>;
}
createRoot(document.getElementById('root')).render(<App/>);
