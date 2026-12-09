import React, { useState } from 'react';
import { X, Copy, Check } from 'lucide-react';

interface GodotBlueprintModalProps {
  onClose: () => void;
}

const GRAPHICS_QUALITY_GDSCRIPT = `# Scene Tree Setup:
# MainWorld (Node3D)
# ├── WorldEnvironment (WorldEnvironment)
# │   [Environment: Background = Sky, Fog Enabled = true (Mode: Exponential, Density: 0.0055,
# │    Light Color: #524c48), Tonemap Mode = ACES, Glow Enabled = true (Bloom: 0.25, Intensity: 0.65),
# │    Adjustment Enabled = true (Contrast: 1.15, Saturation: 0.78, Color Correction = GradientTexture1D)]
# ├── SunLight (DirectionalLight3D)
# │   [Light Color: #ffb778, Energy: 1.8, Shadow Enabled: true,
# │    Directional Shadow Mode: PSSM 2 Splits, Max Distance: 85.0, Shadow Bias: 0.03]
# └── GraphicsQualityManager (Node)  # Attach this script

extends Node
class_name GraphicsQualityManager

@export var world_env: WorldEnvironment
@export var sun_light: DirectionalLight3D
@export_range(0.5, 1.0) var mobile_render_scale: float = 0.80

func _ready() -> void:
\tvar is_mobile: bool = OS.has_feature("mobile") or OS.has_feature("android") or OS.has_feature("ios")
\t_apply_gta4_quality_profile(is_mobile)

func _apply_gta4_quality_profile(is_mobile: bool) -> void:
\tvar root_vp: Viewport = get_viewport()

\tif is_mobile:
\t\t# 1. Scale down shadow map resolution & splits for 60 FPS on mid-range Android
\t\tRenderingServer.directional_shadow_atlas_set_size(1024, true)
\t\troot_vp.scaling_3d_mode = Viewport.SCALING_3D_MODE_BILINEAR
\t\troot_vp.scaling_3d_scale = mobile_render_scale
\t\troot_vp.msaa_3d = Viewport.MSAA_DISABLED

\t\tif sun_light != null:
\t\t\tsun_light.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
\t\t\tsun_light.directional_shadow_max_distance = 65.0

\t\tif world_env != null and world_env.environment != null:
\t\t\tvar env: Environment = world_env.environment
\t\t\t# Keep lightweight fog + ACES + subtle color grading; disable heavy bloom passes on mobile
\t\t\tenv.fog_enabled = true
\t\t\tenv.tonemap_mode = Environment.TONE_MAPPER_ACES
\t\t\tenv.glow_enabled = false
\t\t\tenv.ssao_enabled = false
\t\t\tenv.ssr_enabled = false
\telse:
\t\t# 2. High-detail GTA IV profile for Windows / macOS (Apple Silicon)
\t\tRenderingServer.directional_shadow_atlas_set_size(4096, true)
\t\troot_vp.scaling_3d_scale = 1.0
\t\troot_vp.msaa_3d = Viewport.MSAA_2X

\t\tif sun_light != null:
\t\t\tsun_light.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS
\t\t\tsun_light.directional_shadow_max_distance = 130.0

\t\tif world_env != null and world_env.environment != null:
\t\t\tvar env: Environment = world_env.environment
\t\t\tenv.fog_enabled = true
\t\t\tenv.tonemap_mode = Environment.TONE_MAPPER_ACES
\t\t\tenv.glow_enabled = true
\t\t\tenv.glow_bloom = 0.28
\t\t\tenv.glow_intensity = 0.72
\t\t\tenv.adjustment_enabled = true
\t\t\tenv.adjustment_contrast = 1.15
\t\t\tenv.adjustment_saturation = 0.78`;

const INPUT_MANAGER_GDSCRIPT = `# Scene Tree (attach to Autoload or MainWorld/InputManager):
# InputManager (Node)
# └── MobileHUD (CanvasLayer) [Layer = 10, instantiated only if OS.has_feature("mobile")]
#     ├── JoystickBase (Control) [Anchors: Bottom-Left, Size: 160x160]
#     │   └── JoystickKnob (Control) [Size: 64x64]
#     ├── JumpButton (TouchScreenButton) [Action = "jump"]
#     └── InteractButton (TouchScreenButton) [Action = "interact"]

extends Node
class_name InputManager

@export var mobile_hud_scene: PackedScene
@export var joystick_radius: float = 64.0

var is_mobile: bool = false
var _mobile_layer: CanvasLayer = null
var _stick_base: Control = null
var _stick_knob: Control = null
var _stick_touch_idx: int = -1

func _ready() -> void:
\tis_mobile = OS.has_feature("mobile") or OS.has_feature("android") or OS.has_feature("ios")
\tif is_mobile:
\t\t_spawn_mobile_controls()

func _spawn_mobile_controls() -> void:
\tif mobile_hud_scene != null:
\t\t_mobile_layer = mobile_hud_scene.instantiate() as CanvasLayer
\telse:
\t\t_mobile_layer = _build_default_mobile_layer()

\tadd_child(_mobile_layer)
\t_stick_base = _mobile_layer.get_node_or_null("JoystickBase") as Control
\t_stick_knob = _mobile_layer.get_node_or_null("JoystickBase/JoystickKnob") as Control

func _build_default_mobile_layer() -> CanvasLayer:
\tvar layer := CanvasLayer.new()
\tlayer.name = "MobileHUD"
\tlayer.layer = 10

\tvar base := Control.new()
\tbase.name = "JoystickBase"
\tbase.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
\tbase.offset_left = 36.0
\tbase.offset_top = -196.0
\tbase.offset_right = 196.0
\tbase.offset_bottom = -36.0
\tlayer.add_child(base)

\tvar knob := ColorRect.new()
\tknob.name = "JoystickKnob"
\tknob.color = Color(0.96, 0.62, 0.04, 0.85)
\tknob.size = Vector2(64.0, 64.0)
\tknob.position = Vector2(48.0, 48.0)
\tbase.add_child(knob)

\tvar jump_btn := TouchScreenButton.new()
\tjump_btn.name = "JumpButton"
\tjump_btn.action = &"jump"
\tjump_btn.position = Vector2(1020.0, 520.0)
\tlayer.add_child(jump_btn)

\tvar interact_btn := TouchScreenButton.new()
\tinteract_btn.name = "InteractButton"
\tinteract_btn.action = &"interact"
\tinteract_btn.position = Vector2(1140.0, 440.0)
\tlayer.add_child(interact_btn)

\treturn layer

func _input(event: InputEvent) -> void:
\tif not is_mobile or _stick_base == null:
\t\treturn

\tif event is InputEventScreenTouch:
\t\tvar touch: InputEventScreenTouch = event
\t\tif touch.pressed and _stick_touch_idx == -1 and _stick_base.get_global_rect().has_point(touch.position):
\t\t\t_stick_touch_idx = touch.index
\t\t\t_apply_stick(touch.position)
\t\telif not touch.pressed and touch.index == _stick_touch_idx:
\t\t\t_stick_touch_idx = -1
\t\t\t_reset_stick()
\telif event is InputEventScreenDrag and event.index == _stick_touch_idx:
\t\t_apply_stick(event.position)

func _apply_stick(pos: Vector2) -> void:
\tvar center: Vector2 = _stick_base.global_position + _stick_base.size * 0.5
\tvar delta_vec: Vector2 = (pos - center).limit_length(joystick_radius)
\tif _stick_knob != null:
\t\t_stick_knob.position = _stick_base.size * 0.5 + delta_vec - _stick_knob.size * 0.5

\tvar norm: Vector2 = delta_vec / joystick_radius
\t_update_axis_action(&"move_right", &"move_left", norm.x)
\t_update_axis_action(&"move_backward", &"move_forward", norm.y)

func _update_axis_action(pos_action: StringName, neg_action: StringName, value: float) -> void:
\tconst DEADZONE: float = 0.15
\tif value > DEADZONE:
\t\tInput.action_press(pos_action, value)
\t\tInput.action_release(neg_action)
\telif value < -DEADZONE:
\t\tInput.action_press(neg_action, -value)
\t\tInput.action_release(pos_action)
\telse:
\t\tInput.action_release(pos_action)
\t\tInput.action_release(neg_action)

func _reset_stick() -> void:
\tif _stick_knob != null:
\t\t_stick_knob.position = (_stick_base.size - _stick_knob.size) * 0.5
\tfor act: StringName in [&"move_forward", &"move_backward", &"move_left", &"move_right"]:
\t\tInput.action_release(act)`;

const CITY_BLOCK_SPEC = `CityBlock_Dadar (Node3D)
├── Visuals (Node3D)
│   ├── SidewalkPad (MeshInstance3D)
│   │   [LOD: Visibility Range End = 220.0, Fade = Hysteresis]
│   ├── ApartmentTowerA (MeshInstance3D)
│   │   [Material: Albedo + NormalMap + Wet Puddle RoughnessMap, GI Mode = Static]
│   └── ShopSignboard (MeshInstance3D)
├── Colliders (StaticBody3D) [Layer = 1 ("WorldStatic"), Mask = 0]
│   ├── TowerA_Collision (CollisionShape3D -> BoxShape3D)
│   └── Sidewalk_Collision (CollisionShape3D -> BoxShape3D)
├── PropInstances (MultiMeshInstance3D)
└── Occlusion (Node3D)
    └── TowerA_Occluder (OccluderInstance3D -> BoxOccluder3D)

Mobile Renderer Settings:
• Rendering Method = "mobile"
• LightmapGI (Low/Med) for static alley bounce + 1 ReflectionProbe per block (Update = Once)
• VRAM Compressed textures (ASTC/ETC2 on Android, BPTC on PC/Mac)`;

type TabKey = 'graphics' | 'input' | 'cityblock';

export const GodotBlueprintModal: React.FC<GodotBlueprintModalProps> = ({ onClose }) => {
  const [tab, setTab] = useState<TabKey>('graphics');
  const [copied, setCopied] = useState(false);

  const codeMap: Record<TabKey, string> = {
    graphics: GRAPHICS_QUALITY_GDSCRIPT,
    input: INPUT_MANAGER_GDSCRIPT,
    cityblock: CITY_BLOCK_SPEC,
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(codeMap[tab]);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 md:p-8"
      style={{ backgroundColor: 'rgba(12, 10, 9, 0.88)' }}
    >
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl bg-stone-900 border border-stone-700 overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-800">
          <div>
            <h2 className="font-display text-lg font-bold text-amber-400">
              Godot 4.3 GTA IV Mobile &amp; Desktop Architecture
            </h2>
            <p className="text-xs text-stone-400">
              GraphicsQualityManager.gd · InputManager.gd · City Block Occlusion &amp; Layers
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-stone-300 hover:bg-stone-800 cursor-pointer"
            aria-label="Close Blueprint"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 px-6 py-3 border-b border-stone-800 bg-stone-950/60 overflow-x-auto">
          <div className="flex items-center gap-1.5">
            {(
              [
                ['graphics', 'GraphicsQualityManager.gd'],
                ['input', 'InputManager.gd (4.3)'],
                ['cityblock', 'City Block & Occlusion'],
              ] as [TabKey, string][]
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  tab === k
                    ? 'bg-amber-500 text-stone-950 font-semibold'
                    : 'text-stone-300 hover:bg-stone-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-700 text-xs text-stone-200 hover:bg-stone-800 cursor-pointer whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        <div className="flex-1 overflow-auto p-6 bg-stone-950">
          <pre className="font-mono-num text-xs md:text-sm text-stone-200 leading-relaxed whitespace-pre-wrap">
            {codeMap[tab]}
          </pre>
        </div>
      </div>
    </div>
  );
};
