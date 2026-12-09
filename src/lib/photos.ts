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
  technician: [
    { id: '1649769069590-268b0b994462', alt: 'A technician holding a pair of wrenches', by: 'Bangun Stock Production', page: 'https://unsplash.com/photos/a-man-holding-a-pair-of-wrenches-in-his-hands-_Q-kWJKuYV4' },
    { id: '1782592273598-90436a641d14', alt: 'A young woman in overalls beside a pegboard of tools', by: 'Alireza heidarpour', page: 'https://unsplash.com/photos/young-woman-in-overalls-standing-by-a-tool-covered-pegboard-KVUYuwoOYTA' },
    { id: '1595844730298-b960ff98fee0', alt: 'A tradesperson wearing a leather tool belt', by: 'Callum Hill', page: 'https://unsplash.com/photos/person-wearing-leather-tool-belt-oamw52SCGi0' },
  ],
  phone: [
    { id: '1758876023053-3aa541a0935b', alt: 'A woman looking at her smartphone on a couch', by: 'Vitaly Gariev', page: 'https://unsplash.com/photos/a-woman-looking-at-her-smartphone-on-a-couch-qAuSGkePHV0' },
    { id: '1592890288687-961242c04db8', alt: 'A person holding a smartphone', by: 'Jonas Leupe', page: 'https://unsplash.com/photos/person-in-blue-long-sleeve-shirt-holding-black-smartphone-raWzvTTCBD8' },
    { id: '1541560052-3744e48ab80b', alt: 'A person holding a phone at a table', by: 'charlesdeluvio', page: 'https://unsplash.com/photos/person-holding-iphone-on-table-p0Sn8X2htRs' },
  ],
  docs: [
    { id: '1487274910620-1add53247020', alt: 'An identity document on a clipboard', by: 'Kelly Sikkema', page: 'https://unsplash.com/photos/passport-on-clipboard--NY2yXT2EOE' },
    { id: '1564846824194-346b7871b855', alt: 'A person filling in a form', by: 'Leon Seibert', page: 'https://unsplash.com/photos/person-writing-on-white-form-paper-9i5eqBarv-k' },
    { id: '1639034741369-1e0c771adaeb', alt: 'An identity document beside a keyboard', by: 'Oxana Melis', page: 'https://unsplash.com/photos/a-passport-sitting-on-top-of-a-computer-keyboard-xXS03_k8yc0' },
  ],
  training: [
    { id: '1646579885920-0c9a01cb7078', alt: 'An instructor teaching a class', by: 'Herlambang Tinasih Gusti', page: 'https://unsplash.com/photos/a-man-standing-in-front-of-a-classroom-full-of-students-4OIJ82c6MtU' },
    { id: '1755548836775-39456093a0c3', alt: 'A group of people in a training session', by: 'Frederick Shaw', page: 'https://unsplash.com/photos/group-of-people-gathered-in-a-classroom-setting-eUM4Skbrcsc' },
  ],
  home: [
    { id: '1758687126864-96b61e1b3af0', alt: 'A family relaxing on a couch at home', by: 'Vitaly Gariev', page: 'https://unsplash.com/photos/a-happy-family-of-three-sitting-on-a-couch-tdkQ_CLYtCc' },
    { id: '1758598738327-82de3cb31c56', alt: 'A mother and son on a couch', by: 'Vitaly Gariev', page: 'https://unsplash.com/photos/mother-and-son-sitting-on-a-couch-together-hXKqWugt0-A' },
    { id: '1770736158887-9a0f3702416e', alt: 'A cosy living room', by: 'Clay Banks', page: 'https://unsplash.com/photos/cozy-living-room-with-sectional-sofa-and-fireplace-4iTQFfuiFzc' },
  ],
  planner: [
    { id: '1783099779469-5b02ae272c09', alt: 'An open planner with a pen on a wooden desk', by: 'Cabri Caldwell', page: 'https://unsplash.com/photos/an-open-planner-with-a-pen-on-a-wooden-desk-7ja5zM7PBu8' },
    { id: '1647675558742-4eca661f71ce', alt: 'A planner with a pen', by: '2H Media', page: 'https://unsplash.com/photos/a-planner-with-a-pen-on-top-of-it-TkHbz4Yk348' },
    { id: '1507831273071-5db7707d651b', alt: 'A framed calendar on a table', by: 'Marissa Grootes', page: 'https://unsplash.com/photos/calendar-with-black-frame-on-table-Fj1aWk4LcNg' },
  ],
  support: [
    { id: '1766066014237-00645c74e9c6', alt: 'A smiling support agent wearing a headset', by: 'BaljkanN4', page: 'https://unsplash.com/photos/a-smiling-woman-wearing-a-headset-at-a-computer-wnpf3Q5pkXA' },
    { id: '1626863905121-3b0c0ed7b94c', alt: 'Two support agents in a bright office', by: 'Charanjeet Dhiman', page: 'https://unsplash.com/photos/women-wearing-headsets-in-workspace-mHusyBu4bxM' },
    { id: '1702669010463-3f2088abc0e9', alt: 'A smiling support agent', by: 'Vinicius "amnx" Amano', page: 'https://unsplash.com/photos/a-woman-wearing-a-headset-and-smiling-at-the-camera-Ry3KyBpEGSs' },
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
