import Link from 'next/link'
import { LuArrowUpRight, LuMinus, LuPlus, LuRotateCcw } from 'react-icons/lu'
import { limits, models, profile } from '../lib/models'
import { useShop } from './useShop'

export function ModelPicker({ hasPhoto }: { hasPhoto: boolean }) {
  const { model, fit, switchModel, adjust } = useShop()
  const { sizes, min, max } = limits[model]
  const { height, size } = fit
  const inches = Math.round(height / 2.54)
  return (
    <div className="studioHead">
      <div className="fitHeading">
        <h1>Fitting Room</h1>
        <p className="desktop">
          {hasPhoto
            ? 'Drag a piece onto the model or click for details.'
            : 'Build a look from available pieces.'}
        </p>
      </div>
      <div className="modelSettings">
        <div className="profileRow">
          <div className="profileTabs" role="group" aria-label="Model">
            {models.map((m) => (
              <button key={m} aria-pressed={m === model} onClick={() => switchModel(m)}>
                {m}
              </button>
            ))}
          </div>
          <div className="buildSizes" role="group" aria-label="Model size">
            <span>Size</span>
            {sizes.map((s) => (
              <button key={s} aria-pressed={s === size} onClick={() => adjust({ size: s })}>
                {s}
              </button>
            ))}
          </div>
        </div>
        <div className="heightRow">
          <label htmlFor="modelHeight">Height</label>
          <button
            aria-label="Decrease height"
            disabled={height <= min}
            onClick={() => adjust({ height: height - 1 })}
          >
            <LuMinus />
          </button>
          <input
            id="modelHeight"
            type="range"
            min={min}
            max={max}
            value={height}
            aria-valuetext={height + ' centimetres'}
            aria-describedby="fitNote"
            onChange={(e) => adjust({ height: Number(e.currentTarget.value) })}
          />
          <button
            aria-label="Increase height"
            disabled={height >= max}
            onClick={() => adjust({ height: height + 1 })}
          >
            <LuPlus />
          </button>
          <output htmlFor="modelHeight">
            {height} cm{' '}
            <small>
              {Math.floor(inches / 12)}′ {inches % 12}″
            </small>
          </output>
          <button
            title="Reset size and height"
            aria-label="Reset size and height"
            onClick={() => adjust(profile(model))}
          >
            <LuRotateCcw />
          </button>
        </div>
      </div>
      <Link className="under" href="/shop">
        Shop all <LuArrowUpRight />
      </Link>
      <small id="fitNote">
        {hasPhoto
          ? 'Height scales the preview. Choose clothing sizes separately.'
          : 'No model photo for this selection. Showing available pieces.'}
      </small>
    </div>
  )
}
