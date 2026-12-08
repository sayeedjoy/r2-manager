const browsers = [
  { name: "Microsoft Edge", pattern: /\b(?:Edg|EdgA|EdgiOS|Edge)\/([\d.]+)/ },
  { name: "Opera", pattern: /\b(?:OPR|OPiOS|Opera Mini|Opera Mobi)\/([\d.]+)/ },
  { name: "Opera", pattern: /\bOpera\/.*\bVersion\/([\d.]+)/ },
  { name: "Samsung Internet", pattern: /\bSamsungBrowser\/([\d.]+)/ },
  { name: "Vivaldi", pattern: /\bVivaldi\/([\d.]+)/ },
  { name: "Firefox Focus", pattern: /\bFocus\/([\d.]+)/ },
  { name: "Firefox", pattern: /\b(?:Firefox|FxiOS)\/([\d.]+)/ },
  { name: "Android WebView", pattern: /; wv\).*\bChrome\/([\d.]+)/ },
  { name: "Chromium", pattern: /\bChromium\/([\d.]+)/ },
  { name: "Chrome", pattern: /\b(?:Chrome|CriOS|HeadlessChrome)\/([\d.]+)/ },
  { name: "Safari", pattern: /\bVersion\/([\d.]+).*\bSafari\// },
  {
    name: "Internet Explorer",
    pattern: /\b(?:MSIE |Trident\/.*\brv:)([\d.]+)/,
  },
] as const

const devices = {
  tablet: "Tablet",
  phone: "Phone",
  computer: "Computer",
  unknown: "Unknown device type",
} as const

function deviceFromAgent(agent: string) {
  if (/\biPad\b|Macintosh.*\bMobile\//.test(agent))
    return { label: "iPad", platform: "iPadOS", kind: "tablet" } as const
  if (/\biPhone\b|\biPod\b/.test(agent))
    return { label: "iPhone", platform: "iOS", kind: "phone" } as const
  if (/\bWindows Phone\b/.test(agent))
    return {
      label: "Windows Phone",
      platform: "Windows Phone",
      kind: "phone",
    } as const
  if (/\bAndroid\b/.test(agent)) {
    const kind = /\bMobile\b/.test(agent) ? "phone" : "tablet"
    const model = agent
      .match(/\bAndroid [^;)]+;\s*([^;)]+?)\s+Build\//)?.[1]
      ?.trim()
    return {
      label: model || `Android ${kind}`,
      platform: "Android",
      kind,
    } as const
  }
  if (/\bWindows\b/.test(agent))
    return {
      label: "Windows PC",
      platform: "Windows",
      kind: "computer",
    } as const
  if (/\bMacintosh\b|\bMac OS X\b/.test(agent))
    return { label: "Mac", platform: "macOS", kind: "computer" } as const
  if (/\bCrOS\b/.test(agent))
    return {
      label: "Chromebook",
      platform: "ChromeOS",
      kind: "computer",
    } as const
  if (/\bLinux\b/.test(agent))
    return {
      label: "Linux device",
      platform: "Linux",
      kind: "computer",
    } as const
  return {
    label: "Unknown device",
    platform: "Unknown OS",
    kind: "unknown",
  } as const
}

/** Session display metadata inferred from the user agent recorded at sign-in. */
export function describeSessionDevice(userAgent: string | null) {
  const agent = userAgent ?? ""
  const device = deviceFromAgent(agent)
  const browser = browsers.find(({ pattern }) => pattern.test(agent))
  const version = browser?.pattern.exec(agent)?.[1]?.replace(/\.0\.0\.0$/, "")

  return {
    ...device,
    type: devices[device.kind],
    browser: browser?.name ?? "Unknown browser",
    version,
  }
}
