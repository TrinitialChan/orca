const local = require('node:module').createRequire(process.cwd() + '/package.json')
const { chromium } = local('playwright')
const assert = require('node:assert/strict')
;(async () => {
  const bundle = await local('esbuild').build({
    stdin: {
      resolveDir: process.cwd(),
      loader: 'tsx',
      contents: `
import {createRoot} from 'react-dom/client'
import {useState} from 'react'
import {TerminalFontSizeSetting} from './src/renderer/src/components/settings/terminal/appearance/TerminalFontSizeSetting'
function App(){
 const [settings,save]=useState({terminalFontSize:14})
 return <><TerminalFontSizeSetting settings={settings} updateSettings={save}/><p>Saved size <output>{settings.terminalFontSize}</output></p></>
}
createRoot(document.querySelector('main')).render(<App/>)
`
    },
    write: false,
    bundle: true,
    jsx: 'automatic',
    alias: { '@': process.cwd() + '/src/renderer/src' },
    plugins: [
      {
        name: 'settings-shell',
        setup(b) {
          b.onResolve(
            {
              filter:
                /\/(SettingsFormControls|SearchableSetting|settings-search-keywords|use-translate)$/
            },
            ({ path }) => ({ path, namespace: 'shell' })
          )
          b.onLoad({ filter: /.*/, namespace: 'shell' }, () => ({
            contents: `export const SettingsRow=({control})=>control,SearchableSetting=({children})=>children,searchKeywords=()=>[],useTranslate=()=>((k,t)=>t)`
          }))
        }
      }
    ]
  })
  const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', headless: true })
  try {
    const page = await browser.newPage({ viewport: { width: 380, height: 160 } })
    page.on('pageerror', console.error)
    page.setDefaultTimeout(2500)
    await page.setContent(
      '<style>body{font:16px sans-serif;padding:8px}div{display:flex;gap:8px}input,button{width:50px;text-align:center;font-size:18px}button{width:36px}</style><main>Terminal font size</main>'
    )
    await page.addScriptTag({ content: bundle.outputFiles[0].text })
    const input = page.getByRole('spinbutton')
    for (const [direction, size] of [
      ['Increase', 17],
      ['Decrease', 15]
    ]) {
      await input.fill('16')
      await page
        .getByRole('button', { name: direction + ' font size' })
        .evaluate((button) => button.click())
      const shown = await input.inputValue()
      await input.blur()
      const saved = await page.locator('output').innerText()
      console.log({ direction, shown, saved })
      if (direction === 'Increase') await page.screenshot({ path: process.argv[2] + '.png' })
      assert.deepEqual([shown, saved], [String(size), String(size)])
    }
    await input.fill('9')
    await input.press('Enter')
    assert.equal(await input.inputValue(), '10')
    await input.fill('27')
    await input.blur()
    assert.equal(await input.inputValue(), '24')
  } finally {
    await browser.close()
  }
})()
