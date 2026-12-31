// Who hangs where on the wall. Plain data, tested in Node.

/**
 * The list for setPeople(): everybody in the order of the desks, room by room, managers first, and at the end those
 * without a desk. The same people always give the same order, so no two screens ever change places for nothing.
 * seatOf(id) returns a seat of the layout, or null.
 */
export function deskOrder(layout, agents, seatOf) {
  const place = new Map();
  layout.rooms.forEach((room, r) => room.seats.forEach((seat, i) => place.set(seat.id, r * 1000 + (seat.kind === 'manager' ? 0 : 100) + i)));
  const list = agents.map((agent) => {
    const seat = seatOf(agent.id) ?? null;
    return { agent, seat, at: seat ? place.get(seat.id) ?? 1e6 : 1e6 };
  });
  return list.sort((a, b) => a.at - b.at || (a.agent.id < b.agent.id ? -1 : 1)).map(({ agent, seat }) => ({ agent, seat }));
}
