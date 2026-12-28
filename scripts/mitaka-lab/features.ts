export const parts = ['light', 'motion', 'cloth', 'hair']
export const features = [...parts, 'skin']

export function current(params: URLSearchParams) {
  for (const name of features) params.set(name, 'old')
}

export function pairHair(params: URLSearchParams) {
  if (params.get('cloth') === 'old' && !params.has('hair'))
    params.set('hair', 'old')
}
