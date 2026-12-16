# Playwright profile photos

These 12 JPEGs are generated photos of fictional people and settings. The browser seed creates three provider listings with three images each. The portrait is uploaded first and becomes the primary image.

| Seed persona            | Primary photo                  | Additional photos                        |
| ----------------------- | ------------------------------ | ---------------------------------------- |
| `ui-provider-available` | Courtyard portrait             | Practice room and equipment detail       |
| `ui-provider-recovery`  | Recovery coach portrait        | Mobility studio and recovery tools       |
| `ui-provider-wellness`  | Wellness practitioner portrait | Wellness treatment room and towel detail |

Use `profilePhotoFixture('studio-portrait')` from [profile-photo.ts](../profile-photo.ts) to load a Playwright multipart file. The loader resolves images relative to its own directory, so it works from the repository root and the Playwright package.

## Generation prompts

Each image was generated with the built-in image generation tool. Each scene prompt below was followed by the shared instructions.

- `courtyard-portrait.jpg` — A Black South African woman in her late 30s with short natural coils and a moss-green linen shirt, smiling gently toward camera in a leafy brick courtyard in Johannesburg, open shade, chest-up.
- `studio-portrait.jpg` — A South African man in his early 40s with medium-brown skin and a neatly trimmed beard, wearing a charcoal crew neck shirt, seated near a high window in a small physiotherapy studio, soft side light, chest-up.
- `window-portrait.jpg` — A South African woman in her early 50s of Indian descent with dark hair in a loose bun and a muted plum blouse, looking at camera from beside an office window with a pale backdrop, overcast light, chest-up.
- `outdoor-portrait.jpg` — A Black South African man in his early 30s with close-cropped hair in a slate-blue polo, relaxed expression, against an out-of-focus stone wall and garden in Pretoria, warm late afternoon light, chest-up.
- `practice-room.jpg` — A tidy sports recovery treatment room in a modest South African practice, empty upholstered treatment table with a folded clean towel, simple timber stool, daylight through partially open blinds, photographed from the doorway, landscape composition.
- `equipment-detail.jpg` — A realistic close-up of unbranded resistance bands, a textured charcoal foam roller and folded cream towels on light oak shelving in a small sports recovery studio, soft indirect daylight, landscape composition.

> Use case: photorealistic-natural. Make one standalone photo for fictional sports recovery provider listing snapshots and upload test fixtures. Natural photographic detail, believable proportions and real textures, balanced center crop, everyday documentary style, no text, logos, borders or watermark.

The following six images use a separate shared prompt.

- `recovery-coach-portrait.jpg` — Square head-and-shoulders profile photograph of a fictional South African male sports recovery coach in his late 40s, with light brown skin, a shaved head, subtly graying stubble, and an unbranded rust-red T-shirt. Relaxed smile, softly focused rubber-floored training space in Cape Town behind him, diffused daylight, face near frame center.
- `mobility-studio.jpg` — Wide editorial photograph of an empty contemporary sports mobility studio in Cape Town. Low matte black exercise mats, timber wall bars, soft blue-gray walls, industrial windows and bright morning light. Slightly angled eye-level architectural view, 16:9.
- `recovery-tools.jpg` — Vertical editorial detail photograph of a realistic sports recovery station in Cape Town. Dark rubber floor, two small blue kettlebells and a pair of cork massage balls neatly arranged on a dark bench beside one rolled exercise mat. Daylight from the side, clear natural materials, 3:4.
- `wellness-practitioner-portrait.jpg` — Vertical chest-up profile photograph of a fictional Black South African woman in her late 40s with a neat bundle of salt-and-pepper braids, wearing an unbranded indigo linen top, at a wellness practice in Durban. Direct calm gaze, face near frame center, subdued cream walls and gentle morning light, 4:5.
- `wellness-treatment-room.jpg` — Landscape architectural photograph of an empty wellness treatment room in Durban, South Africa. Cream linen on a low professional massage table with a face cradle, sage-green plaster wall, rattan stool, soft daylight sheer curtains, no people, 4:3.
- `wellness-towel-detail.jpg` — Square documentary close-up of folded cream and sage towels on a rattan trolley beside a plain amber pump bottle and a single sprig of eucalyptus in a Durban wellness studio. Soft late afternoon window light, realistic woven textures and a clean simple composition.

> Use case: photorealistic-natural. Make one standalone photo for fictional South African provider listings in Playwright upload fixtures. Authentic editorial photography, natural proportions and materials, good center crop, no text, brand marks, borders, or watermarks.
