// Visual identity per store section: an emoji for headers and a dot color
// for the live "items landing" list while the model works.
const STYLES = {
  'Produce': { emoji: '🥬', dot: '#22C55E', tint: '#ECFBF2' },
  'Meat & Seafood': { emoji: '🥩', dot: '#EF4444', tint: '#FEF2F2' },
  'Dairy & Eggs': { emoji: '🥚', dot: '#60A5FA', tint: '#EFF6FF' },
  'Bakery': { emoji: '🥖', dot: '#F59E0B', tint: '#FFFBEB' },
  'Frozen': { emoji: '🧊', dot: '#22D3EE', tint: '#ECFEFF' },
  'Pantry & Dry Goods': { emoji: '🥫', dot: '#FB923C', tint: '#FFF7ED' },
  'Beverages': { emoji: '🧃', dot: '#8B5CF6', tint: '#F5F3FF' },
  'Snacks': { emoji: '🍿', dot: '#EC4899', tint: '#FDF2F8' },
  'Household': { emoji: '🧻', dot: '#64748B', tint: '#F1F5F9' },
  'Other': { emoji: '🛒', dot: '#9CA3AF', tint: '#F4F5F7' },
}

export function categoryStyle(name) {
  return STYLES[name] || STYLES.Other
}
