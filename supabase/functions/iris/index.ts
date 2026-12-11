import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { available, formatCount, unsupported } from './metrics.js';

const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
const reply = (data, status = 200) => new Response(JSON.stringify(data), { status, headers });

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers });
  if (req.method !== 'POST') return reply({}, 405);
  try {
    const authorization = req.headers.get('Authorization') || '';
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authorization } } });
    const { data: { user } } = await db.auth.getUser(authorization.replace(/^Bearer /i,''));
    if (!user) return reply({}, 401);
    const { tenant_id, question, topic } = await req.json();
    if (typeof tenant_id !== 'string' || typeof question !== 'string' || !question.trim() || question.length > 600) return reply({}, 400);
    const [membership, profile, city] = await Promise.all([
      db.from('members').select('role').eq('user_id',user.id).eq('tenant_id',tenant_id).maybeSingle(),
      db.from('profiles').select('platform_admin').eq('id',user.id).single(),
      db.from('tenants').select('modules').eq('id',tenant_id).single()
    ]);
    if (profile.error || membership.error || city.error) return reply({}, 403);
    const role = profile.data.platform_admin ? 'geral' : membership.data?.role;
    if (!role) return reply({}, 403);
    const options = available(role, city.data.modules);
    if (!options.length) return reply(unsupported);
    const model = Deno.env.get('GEMINI_MODEL') || 'gemini-3.5-flash';
    const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent', {
      method: 'POST', signal: AbortSignal.timeout(25000),
      headers: { 'x-goog-api-key': Deno.env.get('GEMINI_API_KEY') || '', 'Content-Type':'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: 'Selecione um único indicador que responda integralmente à pergunta. Retorne só a chave. Se pedir nomes, listas, datas, períodos, filtros adicionais, comparações ou detalhes indisponíveis, retorne nenhum. Indicadores: ' + options.map(m => m.key + ' = ' + m.label).join(', ') }] },
        contents: [{ parts: [{ text: JSON.stringify({ pergunta: question, assuntoAnterior: options.find(m => m.key === topic)?.label }) }] }],
        generationConfig: { temperature: 0 }
      })
    });
    if (!response.ok) return reply({ error: 'O Gemini está indisponível. Tente novamente em instantes.' }, 503);
    const result = await response.json();
    const key = result.candidates?.[0]?.content?.parts?.filter(p => !p.thought).map(p => p.text).join('').trim();
    const metric = options.find(m => m.key === key);
    if (!metric) return reply(unsupported);
    let query = db.from(metric.table).select('id', { head:true, count:'exact' }).eq('tenant_id',tenant_id);
    for (const [field,value] of Object.entries(metric.filters || {})) query = query.eq(field,value);
    if (role === 'motorista') query = query.eq('created_by',user.id);
    const { count, error } = await query;
    if (error || count === null) return reply({ error: 'Consulta indisponível.' }, 503);
    return reply(formatCount(metric,count,role));
  } catch { return reply({ error: 'Tente novamente em instantes.' }, 503); }
});
