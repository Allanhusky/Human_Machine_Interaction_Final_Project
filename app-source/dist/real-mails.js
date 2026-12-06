import { REAL_MAILS } from './mail-data.js';
export { REAL_MAILS };
export const MAILBOX_DATE = '2026-11-24';

export function getRealMail(id) { return REAL_MAILS.find(mail => mail.id === id); }
export function replyTemplate(mail, variant = 'original') {
  return variant === 'revised'
    ? `Hello,\n\nRegarding “${mail.subject}”, could you help me confirm the following? ${mail.replyQuestion}\n\nThank you for your help.`
    : `Hello,\n\n${mail.replyQuestion}\n\nThank you.`;
}

export function calendarFile(mail, event) {
  const text = value => String(value ?? '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
  const utc = value => new Date(`${value}+08:00`).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
  const dateField = event.allDay ? ';VALUE=DATE' : '';
  const compact = value => event.allDay ? value.replace(/-/g,'') : utc(value);
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Aster Mail//Final App//EN','CALSCALE:GREGORIAN','BEGIN:VEVENT',`UID:${mail.id}-${event.id}@aster-mail.local`,`DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')}`,`DTSTART${dateField}:${compact(event.start)}`,`DTEND${dateField}:${compact(event.end)}`,`SUMMARY:${text(event.title)}`,`LOCATION:${text(event.location)}`,`DESCRIPTION:${text('Created in Aster Mail. Exporting this reminder does not register, submit, pay or confirm attendance.')}`,'END:VEVENT','END:VCALENDAR',''];
  const encoder=new TextEncoder();
  return lines.map(line=>{
    let chunk='',size=0,result='';
    for(const char of line){
      const bytes=encoder.encode(char).length;
      if(size+bytes>75){result+=chunk+'\r\n';chunk=' ';size=1;}
      chunk+=char;size+=bytes;
    }
    return result+chunk;
  }).join('\r\n');
}
