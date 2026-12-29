import { useState } from 'react';
import { RULE } from './labels';
import { Switch } from './parts';
import type { RuleId } from './sender';
import { useControl } from './useSender';

const GROUPS: { title: string; ids: RuleId[] }[] = [
  { title: 'طلبات المساعدة', ids: ['requestNew', 'requestReview', 'requestApproved', 'requestRejected', 'requestDelivered', 'requestDelegate'] },
  { title: 'الاشتراكات', ids: ['payment'] },
];

export function Events() {
  const { state } = useControl(); // a sender program not restarted yet does not know the newest events
  return GROUPS.map((g) => (
    <section key={g.title} className="am-group">
      <h2>{g.title}</h2>
      <div className="am-rules">{g.ids.filter((id) => state.rules[id]).map((id) => <RuleCard key={id} id={id} />)}</div>
    </section>
  ));
}

function RuleCard({ id }: { id: RuleId }) {
  const { state, act } = useControl();
  const rule = state.rules[id];
  const [text, setText] = useState(rule.text);
  const changed = text !== rule.text;
  return (
    <article className={`am-card am-rule${rule.on ? ' on' : ''}`}>
      <header><div><h3>{RULE[id].title}</h3><p>{RULE[id].hint}</p></div><Switch on={rule.on} label={`${rule.on ? 'إيقاف' : 'تفعيل'}: ${RULE[id].title}`} onChange={(on) => void act(`/rules/${id}`, { on })} /></header>
      <textarea rows={4} maxLength={1000} aria-label={`نص رسالة ${RULE[id].title}`} value={text} onChange={(e) => setText(e.target.value)} placeholder={id === 'payment' ? 'نص مع الصورة (اختياري)' : undefined} />
      {changed && <div className="am-save"><button type="button" className="btn primary" onClick={() => void act(`/rules/${id}`, { text })}>حفظ النص</button><button type="button" className="btn" onClick={() => setText(rule.text)}>تراجع</button></div>}
    </article>
  );
}
