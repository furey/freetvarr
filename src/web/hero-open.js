export const OPEN_SLOP_PX = 8

export const openGateOf = ({ event, blocked = false }) => ({ x: event.clientX, y: event.clientY, id: event.pointerId, blocked })

export const movedGateOf = ({ gate, event }) => {
  if (!gate || gate.blocked || gate.id !== event.pointerId) return gate
  const moved = Math.hypot(event.clientX - gate.x, event.clientY - gate.y) >= OPEN_SLOP_PX
  return moved ? { ...gate, blocked: true } : gate
}

export const blockedGateOf = (gate) => (gate ? { ...gate, blocked: true } : gate)

export const clickOpens = ({ gate, detail, changing = false }) => {
  if (detail === 0) return true
  return !changing && !gate?.blocked
}
