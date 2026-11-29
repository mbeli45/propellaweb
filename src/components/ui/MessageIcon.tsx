import { createLucideIcon } from 'lucide-react'

/**
 * The message icon: a round chat bubble with three dots, matching the mobile
 * app's Ionicons "chatbubble-ellipses". Lucide's MessageCircleMore drawing,
 * defined here because this project's lucide-react (0.294) predates it.
 */
export const MessageIcon = createLucideIcon('MessageCircleMore', [
  ['path', { d: 'M7.9 20A9 9 0 1 0 4 16.1L2 22Z', key: 'vv11sd' }],
  ['path', { d: 'M8 12h.01', key: 'czm47f' }],
  ['path', { d: 'M12 12h.01', key: '1mp3jc' }],
  ['path', { d: 'M16 12h.01', key: '1l6xoz' }],
])

export default MessageIcon
