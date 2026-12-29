'use strict';

import React from 'react';
import PropTypes from 'prop-types';
import {
  HexColorPicker,
  HexColorInput,
  RgbaColorPicker,
  HslaColorPicker,
} from 'react-colorful';

const DEFAULT_HEX = '#ffffff';
const DEFAULT_RGBA = { r: 255, g: 255, b: 255, a: 1 };
const DEFAULT_HSLA = { h: 0, s: 0, l: 1, a: 1 };
const HEX_RE = /^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const RGBA_STRING_RE =
  /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i;
const UNSUPPORTED_CSS_COLOR_KEYWORDS = new Set([
  'inherit',
  'initial',
  'unset',
  'revert',
  'revert-layer',
  'currentcolor',
]);

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function round(value, decimals = 0) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function parseRgbaString(value) {
  if (typeof value !== 'string') {
    return null;
  }

  const match = RGBA_STRING_RE.exec(value.trim());
  if (!match) {
    return null;
  }

  const r = Number(match[1]);
  const g = Number(match[2]);
  const b = Number(match[3]);
  const a = match[4] === undefined ? 1 : Number(match[4]);

  if (
    !Number.isFinite(r) ||
    !Number.isFinite(g) ||
    !Number.isFinite(b) ||
    !Number.isFinite(a)
  ) {
    return null;
  }

  return {
    r: clamp(Math.round(r), 0, 255),
    g: clamp(Math.round(g), 0, 255),
    b: clamp(Math.round(b), 0, 255),
    a: clamp(a, 0, 1),
  };
}

function parseColorStringToRgba(value) {
  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed || UNSUPPORTED_CSS_COLOR_KEYWORDS.has(trimmed.toLowerCase())) {
    return null;
  }

  if (HEX_RE.test(trimmed)) {
    const cleaned = trimmed.replace(/^#/, '');

    if (cleaned.length === 3 || cleaned.length === 4) {
      const r = Number.parseInt(cleaned[0] + cleaned[0], 16);
      const g = Number.parseInt(cleaned[1] + cleaned[1], 16);
      const b = Number.parseInt(cleaned[2] + cleaned[2], 16);
      const a =
        cleaned.length === 4
          ? round(Number.parseInt(cleaned[3] + cleaned[3], 16) / 255, 2)
          : 1;
      return { r, g, b, a };
    }

    const r = Number.parseInt(cleaned.slice(0, 2), 16);
    const g = Number.parseInt(cleaned.slice(2, 4), 16);
    const b = Number.parseInt(cleaned.slice(4, 6), 16);
    const a =
      cleaned.length === 8
        ? round(Number.parseInt(cleaned.slice(6, 8), 16) / 255, 2)
        : 1;
    return { r, g, b, a };
  }

  const directRgba = parseRgbaString(trimmed);
  if (directRgba) {
    return directRgba;
  }

  // Renderer-only fallback: let the browser CSS engine resolve named colors,
  // hsl()/hsla(), modern rgb() syntax, and transparent.
  if (
    typeof document !== 'undefined' &&
    typeof window !== 'undefined' &&
    typeof window.getComputedStyle === 'function'
  ) {
    const probe = document.createElement('span');
    probe.style.display = 'none';
    probe.style.setProperty('color', trimmed, 'important');

    if (!probe.style.color) {
      return null;
    }

    const mountTarget = document.body || document.documentElement;
    if (!mountTarget) {
      return null;
    }

    mountTarget.appendChild(probe);
    try {
      return parseRgbaString(window.getComputedStyle(probe).color);
    } finally {
      probe.remove();
    }
  }

  return null;
}

function hexToRgba(hex) {
  return parseColorStringToRgba(hex) || { ...DEFAULT_RGBA };
}

function rgbaToHex({ r, g, b }) {
  const toHex = (channel) =>
    clamp(Math.round(channel), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function rgbaToHsla({ r, g, b, a = 1 }) {
  const rn = clamp(r, 0, 255) / 255;
  const gn = clamp(g, 0, 255) / 255;
  const bn = clamp(b, 0, 255) / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  const l = (max + min) / 2;

  let h = 0;
  let s = 0;

  if (delta !== 0) {
    s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);
    if (max === rn) {
      h = ((gn - bn) / delta + (gn < bn ? 6 : 0)) * 60;
    } else if (max === gn) {
      h = ((bn - rn) / delta + 2) * 60;
    } else {
      h = ((rn - gn) / delta + 4) * 60;
    }
  }

  return {
    h: round(h, 2),
    s: round(s, 4),
    l: round(l, 4),
    a: clamp(Number.isFinite(a) ? a : 1, 0, 1),
  };
}

function rgbaToHsva({ r, g, b, a = 1 }) {
  const rn = clamp(r, 0, 255) / 255;
  const gn = clamp(g, 0, 255) / 255;
  const bn = clamp(b, 0, 255) / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;

  let h = 0;
  const s = max === 0 ? 0 : delta / max;
  const v = max;

  if (delta !== 0) {
    if (max === rn) {
      h = ((gn - bn) / delta + (gn < bn ? 6 : 0)) * 60;
    } else if (max === gn) {
      h = ((bn - rn) / delta + 2) * 60;
    } else {
      h = ((rn - gn) / delta + 4) * 60;
    }
  }

  return {
    h: round(h, 2),
    s: round(s, 4),
    v: round(v, 4),
    a: clamp(Number.isFinite(a) ? a : 1, 0, 1),
  };
}

function buildDefaultColorPayload(rgba) {
  const hsl = rgbaToHsla(rgba);
  return {
    hex: rgbaToHex(rgba),
    rgb: rgba,
    hsl,
    hsv: rgbaToHsva(rgba),
    oldHue: hsl.h,
  };
}

function normalizeRgba(value) {
  if (value && typeof value === 'object') {
    if (
      typeof value.r === 'number' &&
      typeof value.g === 'number' &&
      typeof value.b === 'number'
    ) {
      return {
        r: clamp(Math.round(value.r), 0, 255),
        g: clamp(Math.round(value.g), 0, 255),
        b: clamp(Math.round(value.b), 0, 255),
        a: clamp(typeof value.a === 'number' ? value.a : 1, 0, 1),
      };
    }

    if (value.rgb) {
      return normalizeRgba(value.rgb);
    }

    if (typeof value.hex === 'string') {
      return hexToRgba(value.hex);
    }
  }

  if (typeof value === 'string') {
    return hexToRgba(value);
  }

  return { ...DEFAULT_RGBA };
}

function normalizeHsla(value) {
  if (value && typeof value === 'object') {
    if (
      typeof value.h === 'number' &&
      typeof value.s === 'number' &&
      typeof value.l === 'number'
    ) {
      return {
        h: clamp(value.h, 0, 360),
        s: clamp(value.s, 0, 1),
        l: clamp(value.l, 0, 1),
        a: clamp(typeof value.a === 'number' ? value.a : 1, 0, 1),
      };
    }

    if (value.hsl) {
      return normalizeHsla(value.hsl);
    }

    if (value.rgb) {
      return rgbaToHsla(normalizeRgba(value.rgb));
    }

    if (typeof value.hex === 'string') {
      return rgbaToHsla(hexToRgba(value.hex));
    }
  }

  if (typeof value === 'string') {
    return rgbaToHsla(hexToRgba(value));
  }

  return { ...DEFAULT_HSLA };
}

class ColorField extends React.Component {
  constructor(props) {
    super(props);
    this.wrapperRef = React.createRef();
    this.swatchRef = React.createRef();
    this.popoverRef = React.createRef();
    this.state = {
      displayColorPicker: false,
      editingChannel: null,
      popoverStyle: null,
    };
    this.handleClick = this.handleClick.bind(this);
    this.handleClose = this.handleClose.bind(this);
    this.handleClickOutside = this.handleClickOutside.bind(this);
    this.handleHexChange = this.handleHexChange.bind(this);
    this.handleRgbaChange = this.handleRgbaChange.bind(this);
    this.handleHslaPickerChange = this.handleHslaPickerChange.bind(this);
    this.handleDefaultRgbaChange = this.handleDefaultRgbaChange.bind(this);
    this.handleDefaultHexChange = this.handleDefaultHexChange.bind(this);
    this.handleChannelBlur = this.handleChannelBlur.bind(this);
    this.positionPopover = this.positionPopover.bind(this);
    this.handleViewportChange = this.handleViewportChange.bind(this);
  }

  render() {
    return (
      <div
        className={`field field-color key-${this.field.key}`}
        ref={this.wrapperRef}
      >
        <div className="field-label">{this.label}</div>
        <div className="color-container">
          <div
            className="color-swatch"
            ref={this.swatchRef}
            onClick={this.handleClick}
          >
            <div className="color" style={this.style} />
          </div>
          {this.state.displayColorPicker ? (
            <div
              className="color-popover"
              ref={this.popoverRef}
              style={this.state.popoverStyle || undefined}
            >
              {this.renderPicker()}
            </div>
          ) : null}
        </div>
        {this.help && <span className="help">{this.help}</span>}
      </div>
    );
  }

  renderPicker() {
    switch (this.format) {
      case 'hex': {
        return (
          <>
            <HexColorPicker
              color={this.hexValue}
              onChange={this.handleHexChange}
            />
            <div className="color-inputs">
              <label className="color-input-group">
                <HexColorInput
                  className="color-input"
                  prefixed
                  color={this.hexValue}
                  onChange={this.handleHexChange}
                  aria-label="Hex color"
                />
                <span className="color-input-label">Hex</span>
              </label>
            </div>
          </>
        );
      }

      case 'rgb': {
        const rgba = this.rgbaValue;
        return (
          <>
            <RgbaColorPicker color={rgba} onChange={this.handleRgbaChange} />
            <div className="color-inputs">
              {this.renderChannelInput('r', 'R', 'Red', rgba.r, 0, 255, 1)}
              {this.renderChannelInput('g', 'G', 'Green', rgba.g, 0, 255, 1)}
              {this.renderChannelInput('b', 'B', 'Blue', rgba.b, 0, 255, 1)}
              {this.renderChannelInput('a', 'A', 'Alpha', rgba.a, 0, 1, 0.01)}
            </div>
          </>
        );
      }

      case 'hsl': {
        const pickerHsla = this.pickerHsla;
        return (
          <>
            <HslaColorPicker
              color={pickerHsla}
              onChange={this.handleHslaPickerChange}
            />
            <div className="color-inputs">
              {this.renderChannelInput(
                'h',
                'H',
                'Hue',
                pickerHsla.h,
                0,
                360,
                1
              )}
              {this.renderChannelInput(
                's',
                'S%',
                'Saturation',
                pickerHsla.s,
                0,
                100,
                1
              )}
              {this.renderChannelInput(
                'l',
                'L%',
                'Lightness',
                pickerHsla.l,
                0,
                100,
                1
              )}
              {this.renderChannelInput(
                'a',
                'A',
                'Alpha',
                pickerHsla.a,
                0,
                1,
                0.01
              )}
            </div>
          </>
        );
      }

      default: {
        const rgba = this.rgbaValue;
        return (
          <>
            <RgbaColorPicker
              color={rgba}
              onChange={this.handleDefaultRgbaChange}
            />
            <div className="color-inputs">
              <label className="color-input-group">
                <HexColorInput
                  className="color-input"
                  prefixed
                  color={this.hexValue}
                  onChange={this.handleDefaultHexChange}
                  aria-label="Hex color"
                />
                <span className="color-input-label">Hex</span>
              </label>
            </div>
          </>
        );
      }
    }
  }

  renderChannelInput(channel, label, ariaLabel, value, min, max, step) {
    const isEditing = this.state.editingChannel?.channel === channel;
    const inputValue = isEditing ? this.state.editingChannel.text : value;

    return (
      <label className="color-input-group" key={channel}>
        <input
          className="color-input"
          type="number"
          min={min}
          max={max}
          step={step}
          value={inputValue}
          aria-label={ariaLabel}
          onChange={(event) =>
            this.handleChannelChange(channel, event.target.value, min, max)
          }
          onBlur={this.handleChannelBlur}
        />
        <span className="color-input-label">{label}</span>
      </label>
    );
  }

  handleClick() {
    this.setState((prevState) => ({
      displayColorPicker: !prevState.displayColorPicker,
      editingChannel: null,
    }));
  }

  handleClose() {
    if (this.state.displayColorPicker) {
      this.setState({ displayColorPicker: false, editingChannel: null });
    }
  }

  componentDidMount() {
    document.addEventListener('click', this.handleClickOutside, true);
  }

  componentDidUpdate(prevProps, prevState) {
    if (this.state.displayColorPicker === prevState.displayColorPicker) {
      return;
    }

    if (this.state.displayColorPicker) {
      this.positionPopover();
      window.addEventListener('resize', this.handleViewportChange);
      document.addEventListener('scroll', this.handleViewportChange, true);
    } else {
      window.removeEventListener('resize', this.handleViewportChange);
      document.removeEventListener('scroll', this.handleViewportChange, true);
    }
  }

  componentWillUnmount() {
    document.removeEventListener('click', this.handleClickOutside, true);
    window.removeEventListener('resize', this.handleViewportChange);
    document.removeEventListener('scroll', this.handleViewportChange, true);
  }

  handleViewportChange() {
    if (this.state.displayColorPicker) {
      this.positionPopover();
    }
  }

  // Keep the popover inside the visible area: open it beside the swatch when
  // there is room, otherwise flip it to the other side, and clamp it to the
  // viewport so it cannot end up outside a scrollable section.
  positionPopover() {
    const popover = this.popoverRef.current;
    const wrapper = this.wrapperRef.current;
    if (!popover || !wrapper) {
      return;
    }

    const anchorRect = (
      this.swatchRef.current || wrapper
    ).getBoundingClientRect();
    const popoverRect = popover.getBoundingClientRect();
    const width = popoverRect.width || popover.offsetWidth || 245;
    const height = popoverRect.height || popover.offsetHeight || 260;
    const viewportWidth =
      window.innerWidth || document.documentElement?.clientWidth || 0;
    const viewportHeight =
      window.innerHeight || document.documentElement?.clientHeight || 0;
    const gap = 4;
    const margin = 8;

    let left = anchorRect.right + gap;
    if (viewportWidth > 0 && left + width > viewportWidth - margin) {
      left = anchorRect.left - width - gap;
    }
    if (viewportWidth > 0) {
      left = clamp(
        left,
        margin,
        Math.max(margin, viewportWidth - width - margin)
      );
    }

    let top = anchorRect.top;
    if (viewportHeight > 0 && top + height > viewportHeight - margin) {
      top = anchorRect.bottom - height;
    }
    if (viewportHeight > 0) {
      top = clamp(
        top,
        margin,
        Math.max(margin, viewportHeight - height - margin)
      );
    }

    const next = {
      top: `${Math.round(top)}px`,
      left: `${Math.round(left)}px`,
    };
    const previous = this.state.popoverStyle;
    if (!previous || previous.top !== next.top || previous.left !== next.left) {
      this.setState({ popoverStyle: next });
    }
  }

  handleClickOutside(event) {
    // Do not use findDOMNode. It doesn’t work with function components and is deprecated in StrictMode. See https://reactjs.org/docs/react-dom.html#finddomnode
    if (
      this.wrapperRef.current &&
      !this.wrapperRef.current.contains(event.target)
    ) {
      this.handleClose();
    }
  }

  handleHexChange(hex) {
    return this.props.onChange(rgbaToHex(hexToRgba(hex)));
  }

  handleRgbaChange(rgba) {
    if (this.state.editingChannel) {
      this.setState({ editingChannel: null });
    }

    return this.props.onChange({
      r: clamp(Math.round(rgba.r), 0, 255),
      g: clamp(Math.round(rgba.g), 0, 255),
      b: clamp(Math.round(rgba.b), 0, 255),
      a: clamp(rgba.a, 0, 1),
    });
  }

  handleHslaPickerChange(hsla) {
    if (this.state.editingChannel) {
      this.setState({ editingChannel: null });
    }

    return this.props.onChange({
      h: clamp(hsla.h, 0, 360),
      s: clamp(round(hsla.s / 100, 4), 0, 1),
      l: clamp(round(hsla.l / 100, 4), 0, 1),
      a: clamp(hsla.a, 0, 1),
    });
  }

  handleDefaultRgbaChange(rgba) {
    const normalized = {
      r: clamp(Math.round(rgba.r), 0, 255),
      g: clamp(Math.round(rgba.g), 0, 255),
      b: clamp(Math.round(rgba.b), 0, 255),
      a: clamp(rgba.a, 0, 1),
    };

    return this.props.onChange(buildDefaultColorPayload(normalized));
  }

  handleDefaultHexChange(hex) {
    const rgba = {
      ...hexToRgba(hex),
      a: this.rgbaValue.a,
    };

    return this.props.onChange(buildDefaultColorPayload(rgba));
  }

  handleChannelChange(channel, rawValue, min, max) {
    if (rawValue === '' || rawValue === '-' || rawValue === '.') {
      this.setState({ editingChannel: { channel, text: rawValue } });
      return;
    }

    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed)) {
      this.setState({ editingChannel: { channel, text: rawValue } });
      return;
    }

    const clamped = clamp(parsed, min, max);
    const displayText = clamped !== parsed ? String(clamped) : rawValue;
    this.setState({ editingChannel: { channel, text: displayText } });

    if (this.format === 'rgb') {
      const next = {
        ...this.rgbaValue,
        [channel]: channel === 'a' ? round(clamped, 2) : Math.round(clamped),
      };
      this.props.onChange(next);
      return;
    }

    if (this.format === 'hsl') {
      const next = {
        ...this.hslaValue,
        [channel]:
          channel === 's' || channel === 'l'
            ? round(clamped / 100, 4)
            : round(clamped, 2),
      };
      this.props.onChange(next);
    }
  }

  handleChannelBlur() {
    if (this.state.editingChannel) {
      this.setState({ editingChannel: null });
    }
  }

  get field() {
    return this.props.field;
  }

  get value() {
    return this.props.value || DEFAULT_HEX;
  }

  get label() {
    return this.field.label;
  }

  get help() {
    return this.field.help;
  }

  get format() {
    return this.field.format;
  }

  get hexValue() {
    if (typeof this.value === 'string') {
      const parsed = parseColorStringToRgba(this.value);
      return rgbaToHex(parsed || DEFAULT_RGBA);
    }

    if (this.value && typeof this.value.hex === 'string') {
      const parsed = parseColorStringToRgba(this.value.hex);
      if (parsed) {
        return rgbaToHex(parsed);
      }
    }

    return rgbaToHex(normalizeRgba(this.value));
  }

  get rgbaValue() {
    return normalizeRgba(this.value);
  }

  get hslaValue() {
    return normalizeHsla(this.value);
  }

  get pickerHsla() {
    const { h, s, l, a } = this.hslaValue;
    return {
      h: round(h),
      s: round(s * 100),
      l: round(l * 100),
      a,
    };
  }

  get style() {
    let style = '';
    switch (this.format) {
      case 'rgb': {
        const { r, g, b, a } = this.rgbaValue;
        style = `rgba(${r}, ${g}, ${b}, ${a})`;
        break;
      }

      case 'hex': {
        style = this.hexValue;
        break;
      }

      case 'hsl': {
        const { h, s, l, a } = this.hslaValue;
        style = `hsla(${h}, ${round(s * 100, 2)}%, ${round(l * 100, 2)}%, ${a})`;
        break;
      }

      default: {
        const { r, g, b, a } = this.rgbaValue;
        style = a < 1 ? `rgba(${r}, ${g}, ${b}, ${a})` : this.hexValue;
      }
    }

    return { background: style };
  }
}

ColorField.propTypes = {
  field: PropTypes.object,
  value: PropTypes.oneOfType([PropTypes.string, PropTypes.object]),
  onChange: PropTypes.func,
};

export default ColorField;
