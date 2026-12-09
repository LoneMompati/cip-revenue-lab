import {useEffect,useState} from 'react';
import {normaliseReport,parseReportHash,reportHash} from './reporting-scope.js';

export default function useReportingScope() {
  const [report,setReport]=useState(()=>parseReportHash(window.location.hash));
  useEffect(()=>{
    const restore=()=>setReport(parseReportHash(window.location.hash));
    window.addEventListener('popstate',restore);
    window.addEventListener('hashchange',restore);
    return ()=>{window.removeEventListener('popstate',restore);window.removeEventListener('hashchange',restore)};
  },[]);
  function update(patch) {
    const next=normaliseReport({...report,...patch});
    const hash=reportHash(next);
    if(hash!==window.location.hash)window.history.pushState(null,'',hash);
    setReport(next);
  }
  return [report,update];
}
