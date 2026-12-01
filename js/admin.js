'use strict';
let token='';
let supabase=null;
let pendingFactorId='';
let pendingChallengeId='';
let currentAdminIsOwner=false;
const $=id=>document.getElementById(id);
const api=async(path,body,query='')=>{
  if(!token)throw Error('Sua sessão administrativa não está ativa. Entre novamente.');
  const response=await fetch('/api/'+path+query,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:body?JSON.stringify(body):undefined,cache:'no-store'});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(data.error||'Falha na solicitação');
  return data;
};
async function initAdminAuth(){
  const response=await fetch('/api/auth-config',{cache:'no-store'});
  const config=await response.json().catch(()=>({}));
  if(!response.ok||!config.url||!config.publishableKey)throw Error(config.error||'Autenticação indisponível neste ambiente.');
  const module=await import('https://esm.sh/@supabase/supabase-js@2.102.0?bundle');
  supabase=module.createClient(config.url,config.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storage:window.sessionStorage}});
  // Mantém as rotas administrativas sincronizadas com a sessão renovada pelo Supabase.
  // O callback é síncrono e não executa operações assíncronas dentro de onAuthStateChange.
  supabase.auth.onAuthStateChange((_event,session)=>{
    token=session?.access_token||'';
  });
}
function setLoginMessage(text){msg('loginMsg',text)}
async function verifyPlatformIdentity(accessToken){
  const response=await fetch('/api/admin-session',{headers:{Authorization:'Bearer '+accessToken},cache:'no-store'});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(data.error||'Esta conta não possui acesso ao painel global.');
  return data;
}
async function openDashboard(session){
  if(!session?.access_token)throw Error('Sessão não encontrada. Entre novamente.');
  token=session.access_token;
  $('adminPassword').value='';
  const sessionInfo=await api('admin-session');
  currentAdminIsOwner=sessionInfo.isOwner===true;
  const adminNav=$('platformAdminsNav');if(adminNav)adminNav.hidden=!currentAdminIsOwner;
  await refresh();
  $('login').classList.add('hidden');
  $('dashboard').classList.remove('hidden');
  $('adminLogout').classList.remove('hidden');
  $('mfaSetup').classList.add('hidden');
  $('mfaChallenge').classList.add('hidden');
  window.__m360CompaniesLoaded=false;
  showAdminPage('overview');
}
async function beginMfaSetup(){
  const {data,error}=await supabase.auth.mfa.enroll({factorType:'totp',friendlyName:'Mapa 360 - Administrador Global'});
  if(error)throw error;
  pendingFactorId=data.id;
  $('mfaQr').src=data.totp.qr_code;
  $('mfaSecret').textContent=data.totp.secret;
  $('mfaSetup').classList.remove('hidden');
  $('mfaChallenge').classList.add('hidden');
  setLoginMessage('Leia o QR Code no aplicativo autenticador e informe o código gerado.');
}
async function beginMfaChallenge(factor){
  pendingFactorId=factor.id;
  const {data,error}=await supabase.auth.mfa.challenge({factorId:factor.id});
  if(error)throw error;
  pendingChallengeId=data.id;
  $('mfaChallenge').classList.remove('hidden');
  $('mfaSetup').classList.add('hidden');
  $('mfaChallengeCode').focus();
  setLoginMessage('Informe o código atual do seu aplicativo autenticador.');
}
async function verifyMfa(code){
  if(!/^\d{6}$/.test(String(code||'')))throw Error('Informe o código de seis dígitos.');
  const {data,error}=await supabase.auth.mfa.verify({factorId:pendingFactorId,challengeId:pendingChallengeId,code:String(code)});
  if(error)throw error;
  const session=data?.session || (await supabase.auth.getSession()).data.session;
  if(!session?.access_token)throw Error('A autenticação foi confirmada, mas a sessão não foi atualizada. Entre novamente.');
  await openDashboard(session);
}
async function startAdminLogin(){
  $('enter').disabled=true;
  setLoginMessage('Validando sua conta…');
  try{
    if(!supabase)await initAdminAuth();
    const username=$('adminUsername').value.trim().toLowerCase();
    const password=$('adminPassword').value;
    if(!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(username))throw Error('Identificador inválido. Use de 3 a 30 caracteres: letras minúsculas, números, ponto, hífen ou sublinhado.');
    if(password.length<8)throw Error('Informe sua senha.');
    const response=await fetch('/api/admin-login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,password}),cache:'no-store'});
    const result=await response.json().catch(()=>({}));
    if(!response.ok||!result.session?.access_token||!result.session?.refresh_token)throw Error(result.error||'Não foi possível iniciar a sessão administrativa.');
    const {data,error}=await supabase.auth.setSession({access_token:result.session.access_token,refresh_token:result.session.refresh_token});
    if(error)throw error;
    if(!data.session?.access_token)throw Error('Não foi possível iniciar a sessão.');
    await verifyPlatformIdentity(data.session.access_token);
    const {data:factorsData,error:factorsError}=await supabase.auth.mfa.listFactors();
    if(factorsError)throw factorsError;
    const factors=factorsData?.totp||[];
    const verified=factors.filter(factor=>factor.status==='verified');
    const unverified=factors.filter(factor=>factor.status==='unverified');
    const {data:assurance,error:assuranceError}=await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if(assuranceError)throw assuranceError;
    if(assurance?.currentLevel==='aal2'){
      const currentSession=(await supabase.auth.getSession()).data.session;
      await openDashboard(currentSession);
    }else if(verified.length){
      await beginMfaChallenge(verified[0]);
    }else if(unverified.length){
      await beginMfaChallenge(unverified[0]);
      setLoginMessage('A configuração do autenticador já foi iniciada nesta conta. Se você salvou o QR Code, informe o código gerado. Se perdeu o QR Code, será necessário redefinir o fator de autenticação.');
    }else{
      await beginMfaSetup();
    }
  }catch(error){
    setLoginMessage(error.message||'Não foi possível autenticar.');
  }finally{
    $('enter').disabled=false;
  }
}
$('enter').addEventListener('click',startAdminLogin);
$('adminPassword').addEventListener('keydown',event=>{if(event.key==='Enter')startAdminLogin()});
$('verifyMfa').addEventListener('click',async()=>{
  $('verifyMfa').disabled=true;
  try{
    const {data,error}=await supabase.auth.mfa.challenge({factorId:pendingFactorId});
    if(error)throw error;
    pendingChallengeId=data.id;
    await verifyMfa($('mfaCode').value.trim());
  }catch(error){setLoginMessage(error.message||'Não foi possível validar o autenticador.')}
  finally{$('verifyMfa').disabled=false}
});
$('verifyChallenge').addEventListener('click',async()=>{
  $('verifyChallenge').disabled=true;
  try{await verifyMfa($('mfaChallengeCode').value.trim())}
  catch(error){setLoginMessage(error.message||'Código inválido ou expirado.')}
  finally{$('verifyChallenge').disabled=false}
});
function adminDialog({title,message,accept='Confirmar',inputLabel='',inputValue='',danger=false}){
 return new Promise(resolve=>{
  const root=$('adminDialog'),wrap=$('adminDialogInputWrap'),input=$('adminDialogInput'),yes=$('adminDialogAccept');
  $('adminDialogTitle').textContent=title;$('adminDialogMessage').textContent=message;yes.textContent=accept;yes.classList.toggle('danger',danger);
  wrap.classList.toggle('hidden',!inputLabel);$('adminDialogInputLabel').textContent=inputLabel;input.value=inputValue;root.hidden=false;
  const finish=value=>{root.hidden=true;yes.removeEventListener('click',onYes);$('adminDialogCancel').removeEventListener('click',onNo);root.removeEventListener('click',onBackdrop);document.removeEventListener('keydown',onKey);resolve(value)};
  const onYes=()=>finish(inputLabel?input.value:true),onNo=()=>finish(null),onBackdrop=e=>{if(e.target.matches('[data-admin-dialog-close]'))onNo()},onKey=e=>{if(e.key==='Escape')onNo();if(e.key==='Enter'&&!inputLabel)onYes()};
  yes.addEventListener('click',onYes);$('adminDialogCancel').addEventListener('click',onNo);root.addEventListener('click',onBackdrop);document.addEventListener('keydown',onKey);
  (inputLabel?input:yes).focus();
 });
}
function msg(id,t){$(id).textContent=t}
function esc(s){return String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function fmtDate(value){if(!value)return '—';const date=new Date(value);if(Number.isNaN(date.getTime()))return String(value);return new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).format(date)}
function completedAt(x){return x.completed_at||x.last_activity_at||x.created_at}
function isCompleted(x){return x.status==='concluída'||x.status==='concluida'||!!x.completed_at}
function companyKey(value){return String(value||'').trim().replace(/\s+/g,' ').toLocaleLowerCase('pt-BR')}
function renderOverview(all,companyData){
  const completed=all.filter(isCompleted);
  const companyRecords=companyData?.companies||[];
  const totals=companyData?.totals||{};
  const completedCount=Number(totals.completed??completed.length);
  const totalAssessments=Number(totals.assessments??all.length);
  const reassessments=companyRecords.reduce((sum,company)=>sum+Math.max(0,Number(company.assessment_counts?.completed||0)-1),0);
  $('metricTotal').textContent=completedCount.toLocaleString('pt-BR');
  $('metricReassessments').textContent=reassessments.toLocaleString('pt-BR');
  $('metricCompanies').textContent=Number(totals.companies??companyRecords.length).toLocaleString('pt-BR');
  const completedAssessments=companyRecords.flatMap(company=>(company.assessments||[]).filter(item=>item.status==='completed'));
  const chartAssessments=completedAssessments.length?completedAssessments:completed;
  const monthly=new Map();
  chartAssessments.forEach(item=>{
    const date=item.completed_at||item.updated_at||item.created_at;
    if(!date)return;
    const parsed=new Date(date);if(Number.isNaN(parsed.getTime()))return;
    const key=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit'}).format(parsed);
    monthly.set(key,(monthly.get(key)||0)+1);
  });
  const months=[...monthly.entries()].sort((a,b)=>a[0].localeCompare(b[0]));
  const chart=$('monthlyChart');
  if(!months.length)chart.innerHTML='<p class="muted">Ainda não há avaliações concluídas.</p>';
  else{
    const max=Math.max(...months.map(x=>x[1]),1);
    chart.innerHTML=months.map(([key,value])=>{
      const [year,month]=key.split('-');
      const label=new Intl.DateTimeFormat('pt-BR',{month:'short',timeZone:'UTC'}).format(new Date(Date.UTC(Number(year),Number(month)-1,1))).replace('.','');
      const height=Math.max(4,Math.round(value/max*130));
      return '<div class="month-column" title="'+esc(label+'/'+year+': '+value+' avaliação(ões)' )+'"><strong>'+value+'</strong><div class="month-bar" style="height:'+height+'px"></div><small>'+esc(label)+'/'+year.slice(2)+'</small></div>';
    }).join('');
  }
  const companyList=companyRecords.map(company=>{
    const counts=company.assessment_counts||{};
    return {name:company.name||'Empresa sem nome',created:company.created_at,total:Number(counts.total||0),draft:Number(counts.draft||0),inProgress:Number(counts.in_progress||0),completed:Number(counts.completed||0),last:company.last_assessment_activity||null};
  }).sort((a,b)=>b.total-a.total||a.name.localeCompare(b.name,'pt-BR'));
  $('companyRows').innerHTML=companyList.map(item=>'<tr><td>'+esc(item.name)+'</td><td>'+esc(fmtDate(item.created))+'</td><td>'+item.total+'</td><td>'+item.draft+'</td><td>'+item.inProgress+'</td><td>'+item.completed+'</td><td>'+esc(fmtDate(item.last))+'</td></tr>').join('')||'<tr><td colspan="7">Nenhuma empresa cadastrada.</td></tr>';
  const byLocation=new Map();
  completed.forEach(item=>{const municipality=String(item.municipality||'').trim();const state=String(item.state||'').trim().toUpperCase();if(!municipality||!/^[A-Z]{2}$/.test(state))return;const key=municipality.toLocaleLowerCase('pt-BR')+'|'+state;if(!byLocation.has(key))byLocation.set(key,{municipality,state,count:0});byLocation.get(key).count++;});
  const locations=[...byLocation.values()].sort((a,b)=>b.count-a.count||a.municipality.localeCompare(b.municipality,'pt-BR'));
  const locationRows=$('locationRows');if(locationRows)locationRows.innerHTML=locations.map(item=>'<tr><td>'+esc(item.municipality)+'</td><td>'+esc(item.state)+'</td><td>'+item.count+'</td></tr>').join('')||'<tr><td colspan="3">Ainda não há localização informada em avaliações concluídas.</td></tr>';
  const locationTotal=locations.reduce((sum,item)=>sum+item.count,0);const locationNotice=$('locationNotice');if(locationNotice)locationNotice.textContent=locationTotal+' avaliação(ões) concluída(s) com município e UF identificados · '+locations.length+' município(s).';
  $('metricsNotice').textContent='Empresas cadastradas e avaliações em rascunho, em andamento e concluídas. Total geral: '+totalAssessments.toLocaleString('pt-BR')+' avaliação(ões). Reavaliações: avaliações concluídas após a primeira por empresa.';
}
async function refresh(){
  const [d,companyData]=await Promise.all([api('admin-evaluations'),api('admin-companies')]);
  const evaluations=d.evaluations||[];
  renderOverview(evaluations,companyData);
  $('rows').innerHTML=evaluations.map(x=>'<tr><td>'+esc(x.company_name)+'</td><td>'+esc(x.contact_name)+'</td><td>'+esc(x.status)+'</td><td>'+esc(fmtDate(x.created_at))+'</td><td>'+esc(fmtDate(x.last_activity_at))+'</td><td>'+(isCompleted(x)?'<button type="button" data-open-result="'+esc(x.id)+'">Abrir resultado</button>':'—')+(currentAdminIsOwner?' <button type="button" class="danger" data-delete-evaluation="'+esc(x.id)+'" data-company="'+esc(x.company_name||'Empresa não informada')+'">Excluir</button>':'')+'</td></tr>').join('')||'<tr><td colspan="6">Nenhum convite cadastrado.</td></tr>';
  if(d.truncated)$('metricsNotice').textContent+=' Atenção: a consulta atingiu o limite de segurança de 10.000 registros; os indicadores podem estar incompletos.';
  if(companyData.truncated?.companies||companyData.truncated?.assessments)$('metricsNotice').textContent+=' Atenção: a consulta de empresas ou avaliações atingiu o limite de segurança do painel; os totais podem estar incompletos.';
}

$('create').onclick=async()=>{try{const d=await api('create-invitation',{company:$('company').value,contact:$('contact').value,email:$('email').value,expiresInDays:Number($('days').value)});$('created').innerHTML='<p><b>Link criado:</b></p><input readonly value="'+esc(d.url)+'" id="newUrl"><button id="copy">Copiar link</button><p class="muted">O link é individual e expira conforme a validade escolhida.</p>';$('copy').onclick=()=>navigator.clipboard.writeText(d.url);await refresh()}catch(e){msg('created',e.message)}};
$('refresh').onclick=()=>refresh().catch(e=>msg('rows',e.message));
$('rows').addEventListener('click',async e=>{
  const deleteButton=e.target.closest('[data-delete-evaluation]');
  if(deleteButton){
    const id=deleteButton.dataset.deleteEvaluation;
    const company=deleteButton.dataset.company||'Empresa não informada';
    const ok=await adminDialog({title:'Excluir avaliação definitivamente',message:'As respostas e os rascunhos vinculados também serão apagados. Esta ação não pode ser desfeita.',accept:'Continuar',danger:true});
    if(!ok)return;
    const confirmation=await adminDialog({title:'Confirmação adicional',message:'Para confirmar, digite exatamente o nome da empresa: '+company,accept:'Excluir avaliação',inputLabel:'Nome da empresa',danger:true});
    if(confirmation===null)return;
    if(confirmation!==company){msg('rows','O nome digitado não corresponde exatamente. Nenhum dado foi excluído.');return;}
    deleteButton.disabled=true;deleteButton.textContent='Excluindo…';
    try{
      await api('delete-evaluation',{id,confirmation});
      msg('rows','Avaliação de "'+company+'" excluída. Indicadores e listas foram atualizados.');
      await refresh();
    }catch(error){
      msg('rows',error.message);
      deleteButton.disabled=false;deleteButton.textContent='Excluir';
    }
    return;
  }
  const button=e.target.closest('[data-open-result]');
  if(!button)return;
  const id=button.dataset.openResult;
  const reportWindow=window.open('about:blank','_blank');
  if(!reportWindow){msg('rows','O navegador bloqueou a nova aba. Permita pop-ups para abrir o relatório.');return;}
  button.disabled=true;button.textContent='Carregando…';
  try{
    const data=await api('admin-result',null,'?id='+encodeURIComponent(id));
    reportWindow.sessionStorage.setItem('m360.admin.report',JSON.stringify({assessment:data.assessment,company_name:data.company_name,submitted_at:data.submitted_at}));
    reportWindow.location.replace('./index.html?admin-report=1');
  }catch(error){reportWindow.close();msg('rows',error.message)}
  finally{button.disabled=false;button.textContent='Abrir resultado'}
});


function showAdminPage(page){
  const allowed=['overview','companyAdmin','assessmentTracking','invitationPanel','platformAdmins','security'];
  if(page==='platformAdmins'&&!currentAdminIsOwner)page='overview';
  if(!allowed.includes(page)) page='overview';
  document.querySelectorAll('.admin-page').forEach(section=>section.classList.toggle('active',section.id===page));
  document.querySelectorAll('[data-admin-page]').forEach(link=>{
    if(link.dataset.adminPage===page) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  });
  if(page==='companyAdmin'&&!window.__m360CompaniesLoaded){
    refreshCompanies().then(()=>{window.__m360CompaniesLoaded=true}).catch(error=>msg('companyAdminNotice',error.message));
  }
}
document.querySelector('.admin-sidebar')?.addEventListener('click',event=>{
  const link=event.target.closest('[data-admin-page]');
  if(!link)return;
  event.preventDefault();
  history.replaceState(null,'',link.getAttribute('href'));
  showAdminPage(link.dataset.adminPage);
});

async function refreshCompanies(){
  const notice=$('companyAdminNotice'), target=$('companyAdminRows');
  notice.textContent='Carregando empresas e usuários…';
  const data=await api('admin-companies');
  const companies=data.companies||[];window.__m360CompanyCache=companies;
  const totals=data.totals||{};
  const metric=(label,value,detail)=>'<article class="metric-card"><span>'+label+'</span><strong>'+Number(value||0).toLocaleString('pt-BR')+'</strong><small class="muted">'+detail+'</small></article>';
  const metrics='<div class="admin-metrics company-admin-metrics">'+
    metric('Empresas cadastradas',totals.companies,'Empresas no ambiente DEV')+
    metric('Usuários vinculados',totals.members,'Vínculos empresariais cadastrados')+
    metric('Avaliações criadas',totals.assessments,'Total de avaliações empresariais')+
    metric('Em rascunho',totals.draft,'Ainda não iniciadas ou em preparação')+
    metric('Em andamento',totals.in_progress,'Com preenchimento iniciado')+
    metric('Concluídas',totals.completed,'Diagnósticos finalizados')+'</div>';
  if(!companies.length){target.innerHTML=metrics+'<p class="muted">Nenhuma empresa cadastrada.</p>';notice.textContent='Consulta concluída.';return;}
  const palette=['#4e91d8','#b779d0','#2da89b','#d58b45','#d56b82','#7c91db','#79a94d','#ba9650'];
  const cards=companies.map((company,index)=>{
    const ac=company.assessment_counts||{}, members=company.members||[];
    const active=members.filter(member=>member.status!=='blocked'&&!(member.banned_until&&new Date(member.banned_until)>new Date())).length;
    const latest=company.last_assessment_activity?fmtDate(company.last_assessment_activity):'Sem atividade registrada';
    return '<button type="button" class="company-board-card" style="--company-accent:'+palette[index%palette.length]+'" data-company-card="'+index+'"><span class="company-card-top"><span><h3>'+esc(company.name)+'</h3><span class="company-card-location">Cadastrada em '+esc(fmtDate(company.created_at))+'</span></span><span class="company-card-status">Empresa</span></span><span class="company-card-stats"><span class="company-card-stat"><strong>'+members.length+'</strong><small>Usuários</small></span><span class="company-card-stat"><strong>'+Number(ac.total||0)+'</strong><small>Avaliações</small></span><span class="company-card-stat"><strong>'+Number(ac.completed||0)+'</strong><small>Concluídas</small></span></span><span class="company-card-footer"><span>'+active+' usuário(s) ativo(s)</span><span>'+esc(latest)+'</span></span><span class="company-card-footer"><b>Abrir informações →</b></span></button>';
  }).join('');
  target.innerHTML=metrics+'<div id="companyCardGrid" class="company-card-grid">'+cards+'</div><section id="companyDetailOverlay" class="company-detail-panel company-detail-view" hidden aria-labelledby="companyDetailTitle"><div class="company-detail-head"><div><h3 id="companyDetailTitle">Empresa</h3><p id="companyDetailSubtitle" class="muted"></p></div><button type="button" id="closeCompanyDetail">Fechar ✕</button></div><div id="companyDetailContent"></div></section>';
  const renderCompanyDetail=(company)=>{
    const members=company.members||[], ac=company.assessment_counts||{};
    const rows=members.map(member=>{
      const blocked=member.status==='blocked'||!!(member.banned_until&&new Date(member.banned_until)>new Date());
      const role=member.is_master_admin?'Administrador Master':(member.role==='admin'?'Administrador':'Membro');
      const state=blocked?'Bloqueado':'Ativo';
      const actions=[];
      if(member.is_master_admin){
        actions.push('<span class="master-badge">ADMIN MASTER · PROTEGIDO</span>');
        actions.push('<button class="danger" data-member-action="remove_master">Remover Master (solicitação do contratante)</button>');
      }else{
        if(member.role!=='admin'&&!blocked) actions.push('<button data-member-action="transfer">Transferir administração para este usuário</button>');
        if(member.role==='admin') actions.push('<button data-member-action="demote">Tornar membro</button>');
        if(member.role==='admin'&&!blocked) actions.push('<button data-member-action="appoint_master">Designar como Administrador Master</button>');
        actions.push(blocked?'<button data-member-action="unblock">Desbloquear</button>':'<button class="danger" data-member-action="block">Bloquear</button>');
        actions.push('<button class="danger" data-member-action="remove">Remover da empresa</button>');
      }
      return '<tr><td>'+esc(member.email||'E-mail indisponível')+'</td><td>'+role+'</td><td>'+state+'</td><td>'+esc(fmtDate(member.created_at))+'</td><td>'+esc(fmtDate(member.last_sign_in_at))+'</td><td>'+esc(fmtDate(member.joined_at))+'</td><td><div style="display:flex;gap:6px;flex-wrap:wrap">'+actions.map(button=>button.replace('<button','<button data-company-id="'+esc(company.id)+'" data-user-id="'+esc(member.user_id)+'"')).join('')+'</div></td></tr>';
    }).join('');
    const assessmentRows=(company.assessments||[]).map(item=>'<tr><td>'+esc(item.title||'Avaliação sem título')+'</td><td>'+esc(item.status==='completed'?'Concluída':item.status==='in_progress'?'Em andamento':'Rascunho')+'</td><td>'+esc(fmtDate(item.created_at))+'</td><td>'+esc(fmtDate(item.updated_at))+'</td></tr>').join('');
    $('companyDetailTitle').textContent=company.name||'Empresa';
    $('companyDetailSubtitle').textContent='Cadastro em '+fmtDate(company.created_at)+' · '+members.length+' usuário(s) vinculado(s)';
    $('companyDetailContent').innerHTML='<div class="admin-metrics company-admin-metrics"><article class="metric-card"><span>Usuários</span><strong>'+members.length+'</strong></article><article class="metric-card"><span>Avaliações</span><strong>'+Number(ac.total||0)+'</strong></article><article class="metric-card"><span>Concluídas</span><strong>'+Number(ac.completed||0)+'</strong></article></div>'+(currentAdminIsOwner?'<p style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" data-delete-company="'+esc(company.id)+'" data-lifecycle-mode="archive">Encerrar e preservar resultados</button><button type="button" class="danger" data-delete-company="'+esc(company.id)+'" data-lifecycle-mode="delete">Excluir definitivamente</button></p>':'')+'<section class="company-detail-section"><h4>Usuários e permissões</h4><div class="company-table-wrap"><table><thead><tr><th>Usuário</th><th>Perfil</th><th>Acesso</th><th>Conta criada em</th><th>Último acesso</th><th>Vinculado em</th><th>Ações</th></tr></thead><tbody>'+ (rows||'<tr><td colspan="7">Nenhum usuário vinculado.</td></tr>')+'</tbody></table></div></section><section class="company-detail-section"><h4>Avaliações da empresa</h4><div class="company-status-pills"><span>'+Number(ac.total||0)+' total</span><span>'+Number(ac.draft||0)+' rascunho(s)</span><span>'+Number(ac.in_progress||0)+' em andamento</span><span>'+Number(ac.completed||0)+' concluída(s)</span></div><div class="company-table-wrap"><table><thead><tr><th>Avaliação</th><th>Status</th><th>Criada em</th><th>Atualizada em</th></tr></thead><tbody>'+(assessmentRows||'<tr><td colspan="4">Esta empresa ainda não criou uma avaliação.</td></tr>')+'</tbody></table></div><p class="muted">Última atividade: '+esc(fmtDate(company.last_assessment_activity))+'</p></section>';
    $('companyCardGrid').hidden=true;
    target.querySelector('.company-admin-metrics').hidden=true;
    $('companyDetailOverlay').hidden=false;
    $('companyDetailOverlay').scrollIntoView({behavior:'smooth',block:'start'});
  };
  target.querySelectorAll('[data-company-card]').forEach(card=>card.addEventListener('click',()=>renderCompanyDetail(companies[Number(card.dataset.companyCard)])));
  $('closeCompanyDetail').textContent='← Voltar para empresas';
  $('closeCompanyDetail').addEventListener('click',()=>{ $('companyDetailOverlay').hidden=true; $('companyCardGrid').hidden=false; target.querySelector('.company-admin-metrics').hidden=false; });
  notice.textContent=companies.length+' empresa(s) carregada(s).'+(data.truncated?.assessments?' A consulta de avaliações atingiu o limite de 5.000 registros.':'');
}
$('refreshCompanies').onclick=()=>refreshCompanies().catch(e=>msg('companyAdminNotice',e.message));
$('generateCompanySignupLink')?.addEventListener('click',async()=>{
  if(!token){msg('companySignupNotice','Entre no painel administrativo para gerar o link.');return;}
  const url=new URL('/conta.html?cadastro=1&entrada=admin',location.origin).toString();
  $('companySignupUrl').value=url;$('companySignupLinkResult').hidden=false;
  try{await navigator.clipboard.writeText(url);msg('companySignupNotice','Link de cadastro gerado e copiado. Envie ao responsável pela empresa.');}
  catch{$('companySignupUrl').focus();$('companySignupUrl').select();msg('companySignupNotice','Link gerado. Copie o endereço exibido e compartilhe com o responsável.');}
});
$('copyCompanySignupLink')?.addEventListener('click',async()=>{
  const input=$('companySignupUrl');if(!input?.value)return;
  try{await navigator.clipboard.writeText(input.value);msg('companySignupNotice','Link copiado.');}
  catch{input.focus();input.select();msg('companySignupNotice','Selecione o endereço e copie.');}
});
$('companyAdminRows').addEventListener('click',async event=>{
  const deleteButton=event.target.closest('[data-delete-company]');
  if(deleteButton){
    if(!currentAdminIsOwner){msg('companyAdminNotice','Somente o Proprietário pode excluir empresas.');return;}
    const companyId=deleteButton.dataset.deleteCompany;
    const company=(window.__m360CompanyCache||[]).find(item=>item.id===companyId);
    const companyName=company?.name||$('companyDetailTitle').textContent;
    const mode=deleteButton.dataset.lifecycleMode||'delete';
    const archiveMode=mode==='archive';
    const typed=await adminDialog({
      title:archiveMode?'Encerrar empresa e preservar resultados':'Excluir empresa e todos os dados',
      message:archiveMode
        ?'A empresa e seus acessos serão removidos. Somente médias agregadas das avaliações concluídas serão preservadas para benchmarking. Respostas individuais, textos, nomes, e-mails, município e dados dos participantes não serão arquivados. Avaliações incompletas serão eliminadas.\n\nDigite exatamente o nome da empresa: '+companyName
        :'Esta ação apagará a empresa, seus membros, convites, avaliações, respostas e históricos. Contas globais e usuários ligados a outras empresas serão preservados.\n\nDigite exatamente o nome da empresa: '+companyName,
      accept:archiveMode?'Encerrar e preservar':'Excluir definitivamente',
      inputLabel:'Nome da empresa',danger:true
    });
    if(typed===null)return;
    if(String(typed).trim().toLocaleLowerCase('pt-BR')!==String(companyName).trim().toLocaleLowerCase('pt-BR')){msg('companyAdminNotice','O nome digitado não corresponde. Nada foi alterado.');return;}
    deleteButton.disabled=true;
    try{
      const result=await api('admin-delete-company',{company_id:companyId,confirmation:companyName,mode});
      if(result.auth_account_deletion_failures) msg('companyAdminNotice','Operação concluída, mas '+Number(result.auth_account_deletion_failures)+' conta(s) exclusiva(s) não puderam ser removidas. É necessária revisão administrativa.');
      else msg('companyAdminNotice',archiveMode
        ?'Empresa encerrada. '+Number(result.archived_company_cohorts||0)+' conjunto(s) agregado(s) preservado(s) para benchmarking; '+Number(result.assessments_deleted||0)+' avaliação(ões) operacional(is) removida(s).'
        :'Empresa excluída definitivamente. '+Number(result.assessments_deleted||0)+' avaliação(ões) e '+Number(result.auth_accounts_deleted||0)+' conta(s) exclusiva(s) removida(s).');
      if(!result.audit_recorded) msg('companyAdminNotice','A operação foi concluída, mas a auditoria final precisa ser verificada.');
      await refreshCompanies();
    }catch(error){msg('companyAdminNotice',error.message);deleteButton.disabled=false;}
    return;
  }
  const button=event.target.closest('[data-member-action]');
  if(!button)return;
  const action=button.dataset.memberAction, companyId=button.dataset.companyId, userId=button.dataset.userId;
  const labels={promote:'tornar este usuário administrador',demote:'rebaixar este administrador para membro',transfer:'conceder a administração a este usuário (os demais administradores serão mantidos)',remove:'remover este usuário da empresa (a conta e as avaliações serão preservadas)',block:'bloquear esta conta em toda a plataforma',unblock:'desbloquear esta conta',appoint_master:'designar este administrador como Administrador Master da empresa',remove_master:'remover o Administrador Master desta empresa, mediante solicitação formal do contratante'};
  const dialogResult=await adminDialog({
    title:action.includes('master')?'Administrador Master':'Confirmar operação',
    message:'Confirma '+labels[action]+'?',
    accept:action==='remove_master'?'Remover Master':'Confirmar',
    inputLabel:action==='remove_master'?'Referência da solicitação formal do contratante (protocolo, e-mail ou documento)':'',
    danger:action==='remove'||action==='block'||action==='remove_master'
  });
  if(!dialogResult)return;
  if(action==='remove_master'&&String(dialogResult).trim().length<5){msg('companyAdminNotice','Informe uma referência válida da solicitação do contratante.');return;}
  button.disabled=true;
  try{
    await api('admin-manage-member',{company_id:companyId,user_id:userId,action,...(action==='remove_master'?{authorization_reference:String(dialogResult).trim()}: {})});
    msg('companyAdminNotice','Operação concluída.');
    await refreshCompanies();
  }catch(error){
    msg('companyAdminNotice',error.message);
    button.disabled=false;
  }
});

$('createPlatformAdmin').addEventListener('click',async()=>{
  const button=$('createPlatformAdmin'),username=$('newAdminUsername').value.trim().toLowerCase(),password=$('newAdminPassword').value;
  button.disabled=true;
  try{
    if(!currentAdminIsOwner)throw Error('Somente o Proprietário pode criar administradores.');
    const result=await api('admin-create-platform-admin',{username,password});
    $('newAdminPassword').value='';
    msg('platformAdminNotice','Acesso '+result.username+' criado como Administrador Global Operacional. No primeiro login, a pessoa deverá configurar o próprio autenticador. Anote e entregue a senha inicial com segurança.');
    $('newAdminUsername').value='';
  }catch(error){msg('platformAdminNotice',error.message)}
  finally{button.disabled=false}
});

$('changeAdminPassword').addEventListener('click',async()=>{
  const button=$('changeAdminPassword');
  const currentPassword=$('currentAdminPassword').value;
  const newPassword=$('newAdminPasswordChange').value;
  const confirmation=$('confirmAdminPasswordChange').value;
  button.disabled=true;
  msg('passwordChangeNotice','Validando os dados e a identidade…');
  try{
    if(!currentPassword)throw Error('Informe sua senha atual.');
    if(newPassword.length<14||newPassword.length>128)throw Error('A nova senha deve ter entre 14 e 128 caracteres.');
    if(!/[a-z]/.test(newPassword)||!/[A-Z]/.test(newPassword)||!/[0-9]/.test(newPassword)||!/[^A-Za-z0-9]/.test(newPassword))throw Error('Use letras maiúsculas e minúsculas, número e símbolo.');
    if(newPassword!==confirmation)throw Error('A confirmação da nova senha não confere.');
    if(newPassword===currentPassword)throw Error('A nova senha deve ser diferente da senha atual.');
    await api('admin-change-password',{currentPassword,newPassword});
    $('currentAdminPassword').value='';
    $('newAdminPasswordChange').value='';
    $('confirmAdminPasswordChange').value='';
    msg('passwordChangeNotice','Senha alterada com sucesso. Por segurança, você será desconectado. Entre novamente usando a nova senha e seu autenticador.');
    await supabase.auth.signOut();
    token='';
    $('dashboard').classList.add('hidden');
    $('login').classList.remove('hidden');
    $('adminLogout').classList.add('hidden');
    $('adminPassword').value='';
    currentAdminIsOwner=false;
    const adminNav=$('platformAdminsNav');if(adminNav)adminNav.hidden=true;
    setLoginMessage('Senha alterada. Entre com a nova senha.');
  }catch(error){msg('passwordChangeNotice',error.message||'Não foi possível alterar a senha.');}
  finally{button.disabled=false;}
});

$('adminLogout').addEventListener('click',async()=>{
  $('adminLogout').disabled=true;
  try{if(supabase)await supabase.auth.signOut()}
  finally{
    token='';
    $('dashboard').classList.add('hidden');
    $('login').classList.remove('hidden');
    $('adminLogout').classList.add('hidden');
    $('adminPassword').value='';
    currentAdminIsOwner=false;
    const adminNav=$('platformAdminsNav');if(adminNav)adminNav.hidden=true;
    $('adminLogout').disabled=false;
    setLoginMessage('Sessão encerrada.');
  }
});
