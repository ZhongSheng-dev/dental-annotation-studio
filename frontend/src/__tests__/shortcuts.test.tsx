import { test, expect, vi, afterEach } from 'vitest'
import { cleanup, render, fireEvent } from '@testing-library/react'
import App from '../App'
import { setStudio, useStudioStore } from '../store/useStudioStore'

vi.mock('../components/DualCanvasWorkspace', () => ({ DualCanvasWorkspace: () => null }))
afterEach(() => {
  cleanup()
  setStudio(useStudioStore.getInitialState())
})

test('shortcuts dispatch once and ignore fields, dialogs and modified keys', () => {
  const actions = {
    init: vi.fn(), step: vi.fn(), fit: vi.fn(), undo: vi.fn(), redo: vi.fn(),
    remove: vi.fn(), quick: vi.fn(), prevTooth: vi.fn(), nextTooth: vi.fn(),
    nextUnreviewed: vi.fn(), confirmNext: vi.fn(),
  }
  setStudio(actions)
  const { container } = render(<><App/><input/><dialog open/></>)
  const state = useStudioStore.getState
  const press = (key: string, options = {}) => fireEvent.keyDown(window, {key, ...options})
  press('h')
  press('Enter')
  press('c')
  expect(state().hideOverlay).toBe(false)
  container.querySelector('dialog')!.removeAttribute('open')
  for (const key of ['h','d','Enter','g','Delete']) {
    fireEvent.keyDown(container.querySelector('input')!, {key})
  }
  press('c', {ctrlKey:true})
  press('g', {altKey:true})
  press('Enter', {repeat:true})
  expect(actions.quick).not.toHaveBeenCalled()
  expect(actions.confirmNext).not.toHaveBeenCalled()
  expect(actions.remove).not.toHaveBeenCalled()
  expect(state().canvasLayout).toBe('single')
  expect(state().hideOverlay).toBe(false)
  press('d')
  expect(state().canvasLayout).toBe('dual')
  press(' ')
  press('h')
  expect(state().hideOverlay).toBe(true)
  fireEvent.keyUp(window, {key:'h'})
  expect(state().hideOverlay).toBe(false)
  expect(state().space).toBe(true)
  press('h')
  fireEvent.blur(window)
  expect(state().space || state().hideOverlay).toBe(false)
  for (const [index, mode] of ['quick','lesion','manual'].entries()) {
    press(String(index+1))
    expect(state().mode).toBe(mode)
  }
  for (const key of ['[',']','0','Delete','q','e','n','Enter','Escape']) press(key)
  for (const key of ['z','y']) press(key, {ctrlKey:true})
  for (const key of ['c','g']) {
    press(key)
    press(key, {shiftKey:true})
  }
  expect(actions.quick.mock.calls).toEqual([
    ['caries','positive'],['caries','negative'],['gingivitis','positive'],['gingivitis','negative']
  ])
  expect(actions.step.mock.calls).toEqual([[-1],[1]])
  for (const [name, action] of Object.entries(actions)) {
    if (!['quick','step'].includes(name)) expect(action, name).toHaveBeenCalledTimes(1)
  }
})
