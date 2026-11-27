# Appliance Timer Card

A Home Assistant dashboard card that shows running appliances with a live countdown: an arc gauge, progress bar, runtime and energy.

- **One appliance running:** large gauge with the countdown and end time, plus Program / Progress / Runtime / Energy rows
- **Several running:** compact rows, each with its own ring gauge and progress bar
- **Nothing running:** a short "Nothing running" line with each appliance's current state, a compact row of glyphs (`idle_style: icons`), or hide the card completely
- Turns amber in the last few minutes, blue when a timer is paused; tap an appliance to open its more-info dialog
- Works with program-based appliances (program sensor + end-time sensor) and with plain `timer` helpers

## Installation (HACS)

1. HACS → ⋮ → **Custom repositories** → add this repo's URL, type **Dashboard**
2. Install **Appliance Timer Card** and reload the browser

Manual: copy `appliance-timer-card.js` to `/config/www/` and add `/local/appliance-timer-card.js` as a JavaScript module resource.

## Configuration

```yaml
type: custom:appliance-timer-card
title: Appliances
appliances:
  - name: Oven
    model: Combi oven
    icon: mdi:toaster-oven
    program: sensor.oven_program        # running when state is not an idle state
    status: sensor.oven_status          # optional, shown in the pill
    end: sensor.oven_program_end        # optional, timestamp or "HH:MM"
    energy: sensor.oven_energy_program  # optional
  - name: Dishwasher
    icon: mdi:dishwasher
    timer: timer.dishwasher             # timer helper: active / paused / idle
```

### Card options

| Option | Default | Description |
|---|---|---|
| `title` | `Appliances` | Card title; set to `""` to hide it |
| `layout` | `auto` | `auto` (large gauge for one appliance, compact for several), `hero`, `compact` |
| `hide_when_idle` | `false` | Hide the whole card when nothing is running |
| `idle_style` | `full` | `full` shows "Nothing running" with a chip per appliance; `icons` collapses the idle card to one row: the title plus a round glyph per appliance (tap for details, hover for its state); `gauge` shows a full ring per appliance with its idle state in the centre (e.g. a red "Off" for a stove) |
| `idle_color` | `var(--error-color)` | Ring and text colour for `idle_style: gauge` |
| `warn_minutes` | `5` | Turn amber when less than this many minutes remain |

### Appliance options

| Option | Description |
|---|---|
| `name`, `model`, `icon` | Display |
| `program` | Entity whose state shows the running program. Required unless `timer` is set |
| `timer` | `timer.*` helper; takes precedence over `program` for running state and countdown |
| `status` | Entity shown in the status pill |
| `end` | End-time entity (ISO timestamp or `HH:MM`) |
| `remaining` | Alternative to `end`: remaining-time entity in s / min / h |
| `energy` | Energy entity for the current program |
| `idle_states` | States that mean "not running" (default: `standby`, `not_connected`, `unavailable`, `unknown`, `off`, `idle`, `none`) |
| `color` | Accent color for this appliance (any CSS color) |
| `idle_color` | Per-appliance override of the card's `idle_color` |
| `idle_label` | Text in the idle ring instead of the entity state (e.g. `Off`) |

Without an `end` or `remaining` entity, the card shows elapsed time instead of a countdown.

### Notes

- For program-based appliances, runtime and progress start from the program entity's `last_changed`. A Home Assistant restart resets that timestamp, so progress restarts after a reboot. Countdowns based on the end time are unaffected.
- Theme colors can be changed with `card-mod` or theme variables: `--atc-accent`, `--atc-warn`, `--atc-pause`, `--atc-track`.
