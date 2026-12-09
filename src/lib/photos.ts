/** Stock photographs (Unsplash licence). They illustrate the trades; they are NOT photos of NammaFix technicians.
 *  Every <Photo> falls back to an original illustration if an image fails to load. */
const u = (id: string, w = 900) => `https://images.unsplash.com/photo-${id}?fm=jpg&q=70&w=${w}&auto=format&fit=crop&ixlib=rb-4.1.0`
export interface Pic { id: string; alt: string; by: string; page: string }
export const PICS: Record<string, Pic[]> = {
  plumbing: [
    { id: '1749532125405-70950966b0e5', alt: 'A plumber repairing pipework in a bathroom', by: 'bhagya laxmi', page: 'https://unsplash.com/photos/jaP5ClBdIyU' },
    { id: '1676210134188-4c05dd172f89', alt: 'A man working on a pipe in a wall', by: 'Timur Shakerzianov', page: 'https://unsplash.com/photos/c314Gh8dXAo' },
  ],
  electrical: [
    { id: '1758101755915-462eddc23f57', alt: 'An electrician testing an electrical panel with a multimeter', by: 'Toolmash Expo', page: 'https://unsplash.com/photos/PkHf7BUWbtk' },
    { id: '1621905251189-08b45d6a269e', alt: 'An electrician installing wiring', by: 'Emmanuel Ikwuegbu', page: 'https://unsplash.com/photos/_2AlIm-F6pw' },
  ],
  carpentry: [
    { id: '1779031242515-205111711b23', alt: 'A carpenter working on wood with tools in a workshop', by: 'Minh Đức', page: 'https://unsplash.com/photos/lQIUbkn6jj4' },
    { id: '1595844730298-b960ff98fee0', alt: 'A leather tool belt with a tape measure', by: 'Callum Hill', page: 'https://unsplash.com/photos/oamw52SCGi0' },
  ],
  'appliance-repair': [
    { id: '1604335399105-a0c585fd81a1', alt: 'A white front-load washing machine', by: 'Oli Woodman', page: 'https://unsplash.com/photos/nUL_PP69IPA' },
    { id: '1764705637770-9fc400e090cb', alt: 'Close-up of a washing machine', by: 'Jeroen Overschie', page: 'https://unsplash.com/photos/hHn7bbq8Y9s' },
  ],
  'water-purifier': [
    { id: '1659346435902-9bd10146b5d9', alt: 'A water bottle on a kitchen counter', by: 'Bluewater Sweden', page: 'https://unsplash.com/photos/c_sKQHxobPk' },
    { id: '1667404164793-5d73efb57b47', alt: 'A kitchen sink and faucet', by: 'Bluewater Sweden', page: 'https://unsplash.com/photos/NcbU7Etc4mY' },
  ],
  general: [
    { id: '1786204697642-328c597b6f05', alt: 'A person applying caulk to a window frame', by: 'Matt Adams', page: 'https://unsplash.com/photos/7PiboaUAB_0' },
    { id: '1581783898377-1c85bf937427', alt: 'A hammer and screwdriver', by: 'Julie Molliver', page: 'https://unsplash.com/photos/Z3vFp7szCAY' },
    { id: '1606676539940-12768ce0e762', alt: 'A cordless drill, hammer and stud finder', by: 'Sam Clarke', page: 'https://unsplash.com/photos/ZEfFgaXVaV4' },
  ],
}
export const photoUrl = (p: Pic, w = 900) => u(p.id, w)
export const pic = (slug: string, i = 0): Pic => { const l = PICS[slug] ?? PICS.general; return l[i % l.length] }
export const ALL_PICS = Object.values(PICS).flat()
