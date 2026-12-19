// Catches an error thrown while a screen is being drawn, and shows `fallback` in its place, so one fault is a
// card with a way back and never a blank page. React only lets a class do this. (React itself notes the
// error in the browser's console; nothing is added to it here.)
import { Component, type ReactNode } from 'react'

type Props = {
  children: ReactNode
  /** What to show once something went wrong. `retry` clears the error and draws the children again. */
  fallback: (error: unknown, retry: () => void) => ReactNode
}
type State = { caught: boolean; error?: unknown }

export default class CatchError extends Component<Props, State> {
  state: State = { caught: false }

  static getDerivedStateFromError(error: unknown): State {
    return { caught: true, error }
  }

  retry = () => this.setState({ caught: false, error: undefined })

  render() {
    return this.state.caught ? this.props.fallback(this.state.error, this.retry) : this.props.children
  }
}
