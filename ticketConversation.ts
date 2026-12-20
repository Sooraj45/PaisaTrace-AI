type Entry = {ticketId:string;createdAt:number;sender:string;text:string;id?:string;internal?:boolean;visibility?:string;kind?:string;automated?:boolean};
export function ticketConversation(ticket:{id:string;createdAt:number;reason?:string;note?:string}, records:Entry[], team:boolean):Entry[] {
  const messages = records.filter(m=>m.ticketId===ticket.id && (team || (!m.internal && m.visibility!=="internal" && m.sender!=="internal")));
  const opening = ticket.note?.trim() || ticket.reason?.trim();
  if (opening && !messages.some(m=>m.sender==="merchant" && m.createdAt===ticket.createdAt && m.text===opening)) {
    messages.unshift({id:ticket.id+"-opening",ticketId:ticket.id,createdAt:ticket.createdAt,sender:"merchant",text:opening});
  }
  return messages.sort((a,b)=>a.createdAt-b.createdAt);
}
