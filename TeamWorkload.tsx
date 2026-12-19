import React from "react";
import { ArrowRight, Clock3, Inbox, UsersRound } from "lucide-react";
import roster from "./ops-team.json" with { type: "json" };
import portraits from "./team-portraits.jpg";
import supervisorPortrait from "./supervisor-portrait.jpg";
import "./TeamWorkload.css";

type Member = { name: string; team: string };
type Ticket = { status: string; assignedTo?: string; slaDueAt?: number };
type MemberWork = Member & { open: number; overdue: number };
type Props = { agents: Member[]; tickets: Ticket[]; showAgent: (name: string) => void };
const number = new Intl.NumberFormat("en-IN");

function teamWorkload(agents: Member[], tickets: Ticket[], now: number) {
  const byName = new Map<string, MemberWork>();
  const include = (name: string, team: string) => {
    let member = byName.get(name);
    if (!member) {
      member = { name, team, open: 0, overdue: 0 };
      byName.set(name, member);
    }
    return member;
  };
  agents.forEach(agent => include(agent.name, agent.team));
  include("Supervisor", "Operations supervision");
  let open = 0;
  let overdue = 0;
  for (const ticket of tickets) {
    const member = include(ticket.assignedTo || "Unassigned", "Ticket queue");
    if (ticket.status !== "Received" && ticket.status !== "Checking") continue;
    member.open++;
    open++;
    if (ticket.slaDueAt && ticket.slaDueAt < now) {
      member.overdue++;
      overdue++;
    }
  }
  return { members: [...byName.values()], people: byName.size - Number(byName.has("Unassigned")), open, overdue };
}

function Portrait({ name }: { name: string }) {
  if (name === "Supervisor") return <img className="tw-portrait" src={supervisorPortrait} alt="" />;
  const index = roster.findIndex(agent => agent.name === name);
  if (index < 0) {
    const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();
    return <span className="tw-portrait tw-initials" aria-hidden="true">{initials}</span>;
  }
  return <span className="tw-portrait tw-photo" aria-hidden="true" style={{
    backgroundImage: `url(${portraits})`,
    backgroundPosition: `${index % 3 * 50}% ${Math.floor(index / 3) * 100}%`,
  }} />;
}

export default function TeamWorkload({ agents, tickets, showAgent }: Props) {
  const { members, people, open, overdue } = teamWorkload(agents, tickets, Date.now());
  const totals = [
    { label: "Team members", value: people, Icon: UsersRound },
    { label: "Open tickets", value: open, Icon: Inbox },
    { label: "Overdue", value: overdue, Icon: Clock3 },
  ];
  return (
    <div className="team-workload">
      <dl className="tw-totals" aria-label="Workload summary">
        {totals.map(({ label, value, Icon }) => (
          <div key={label}>
            <dt><Icon size={17} aria-hidden="true" />{label}</dt>
            <dd>{number.format(value)}</dd>
          </div>
        ))}
      </dl>
      <div className="tw-roster">
        <table aria-label="Workload by team member" role="table">
          <thead><tr>
            <th scope="col">Agent</th><th scope="col">Open tickets</th>
            <th scope="col">Overdue</th><th scope="col"><span className="tw-sr">Ticket queue</span></th>
          </tr></thead>
          <tbody>
            {members.map(member => (
              <tr key={member.name}>
                <td className="tw-person">
                  <Portrait name={member.name} />
                  <div><h2>{member.name}</h2><small>{member.team}</small></div>
                </td>
                <td className="tw-open">
                  <span className="tw-mobile-label" aria-hidden="true">Open tickets</span>
                  <b>{number.format(member.open)}</b>
                </td>
                <td className="tw-due">
                  <span className="tw-mobile-label" aria-hidden="true">Overdue</span>
                  <span className={member.overdue ? "tw-overdue" : "tw-zero"}>
                    {member.overdue > 0 && <Clock3 size={13} aria-hidden="true" />}
                    {number.format(member.overdue)}
                  </span>
                </td>
                <td className="tw-action"><button type="button" aria-label={`View assigned tickets for ${member.name}`}
                  onClick={() => showAgent(member.name)}>
                  <span>View tickets</span><ArrowRight size={16} aria-hidden="true" />
                </button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
