#!/usr/bin/env python3
"""
GLB Bone Inspector - Reads GLB header + JSON chunk only, no binary chunk loading.
Outputs bone hierarchy to docs/bones.md
"""
import struct
import json
import sys
from pathlib import Path


def read_glb_header(filepath):
    with open(filepath, 'rb') as f:
        magic = f.read(4)
        if magic not in (b'gltf', b'glTF'):
            raise ValueError(f"Not a valid GLB file (magic = {magic!r})")
        version = struct.unpack('<I', f.read(4))[0]
        length = struct.unpack('<I', f.read(4))[0]
        print(f"GLB Version: {version}, Total Length: {length}")
        json_data = None
        while f.tell() < length:
            chunk_length = struct.unpack('<I', f.read(4))[0]
            chunk_type = f.read(4)
            if chunk_type == b'JSON':
                json_bytes = f.read(chunk_length)
                json_data = json.loads(json_bytes.decode('utf-8'))
                print(f"Found JSON chunk at offset {f.tell()-chunk_length-8}, length {chunk_length}")
                break
            elif chunk_type == b'BIN\x00':
                print(f"Found BIN chunk, skipping")
                f.seek(chunk_length, 1)
            else:
                print(f"Unknown chunk type: {chunk_type}")
                f.seek(chunk_length, 1)
        return json_data


def build_bone_hierarchy(gltf_data):
    nodes = gltf_data.get('nodes', [])
    skins = gltf_data.get('skins', [])
    if not skins:
        return None, nodes
    skin = None
    for s in skins:
        joints = s.get('joints', [])
        joint_names = [nodes[idx].get('name', '') for idx in joints if idx < len(nodes)]
        if any('mixamorig' in n for n in joint_names):
            skin = s
            break
    if skin is None:
        skin = skins[0]
    joint_indices = skin.get('joints', [])
    joint_nodes = {idx: nodes[idx] for idx in joint_indices if idx < len(nodes)}
    children_map = {idx: [] for idx in joint_nodes}
    root_indices = []
    for idx in joint_nodes:
        parent_idx = None
        for other_idx, other_node in joint_nodes.items():
            if 'children' in other_node and idx in other_node['children']:
                parent_idx = other_idx
                break
        if parent_idx is not None:
            children_map[parent_idx].append(idx)
        else:
            root_indices.append(idx)
    return {
        'joint_nodes': joint_nodes,
        'children_map': children_map,
        'root_indices': root_indices,
        'skin': skin,
        'nodes': nodes
    }, nodes


def detect_naming_convention(joint_nodes):
    names = [node.get('name', '') for node in joint_nodes.values()]
    conventions = []
    if any('mixamorig' in n for n in names):
        conventions.append('Mixamo (mixamorig:)')
    if any(n.startswith('DEF-') for n in names):
        conventions.append('Rigify (DEF-)')
    if any(n.startswith('ORG-') for n in names):
        conventions.append('Rigify (ORG-)')
    if any('Hips' == n or 'hips' == n.lower() for n in names):
        conventions.append('Unity Humanoid (Hips)')
    if any('Pelvis' == n for n in names):
        conventions.append('Unity Humanoid (Pelvis)')
    return conventions if conventions else ['Custom/Unknown']


def find_key_bones(joint_nodes):
    key_bones = {k: None for k in ['hips','spine','chest','neck','head','shoulder_L','shoulder_R','arm_L','arm_R','forearm_L','forearm_R','hand_L','hand_R','upleg_L','upleg_R','leg_L','leg_R','foot_L','foot_R','toe_L','toe_R']}
    key_bones['fingers'] = []
    name_lower_map = {idx: node.get('name', '').lower() for idx, node in joint_nodes.items()}
    patterns = {
        'hips': ['hips', 'hip', 'pelvis'],
        'spine': ['spine', 'spine1', 'spine01'],
        'chest': ['chest', 'spine2', 'spine02', 'spine3', 'spine03'],
        'neck': ['neck'],
        'head': ['head'],
        'shoulder_L': ['leftshoulder', 'l_shoulder', 'shoulder_l'],
        'shoulder_R': ['rightshoulder', 'r_shoulder', 'shoulder_r'],
        'arm_L': ['leftarm', 'left_uparm', 'l_upperarm', 'upperarm_l'],
        'arm_R': ['rightarm', 'right_uparm', 'r_upperarm', 'upperarm_r'],
        'forearm_L': ['leftforearm', 'left_lowarm', 'l_forearm', 'forearm_l', 'lowerarm_l'],
        'forearm_R': ['rightforearm', 'right_lowarm', 'r_forearm', 'forearm_r', 'lowerarm_r'],
        'hand_L': ['lefthand', 'left_hand', 'l_hand', 'hand_l', 'wrist_l'],
        'hand_R': ['righthand', 'right_hand', 'r_hand', 'hand_r', 'wrist_r'],
        'upleg_L': ['leftupleg', 'left_upleg', 'l_upleg', 'thigh_l', 'upleg_l'],
        'upleg_R': ['rightupleg', 'right_upleg', 'r_upleg', 'thigh_r', 'upleg_r'],
        'leg_L': ['leftleg', 'left_leg', 'l_leg', 'shin_l', 'calf_l', 'lowerleg_l'],
        'leg_R': ['rightleg', 'right_leg', 'r_leg', 'shin_r', 'calf_r', 'lowerleg_r'],
        'foot_L': ['leftfoot', 'left_foot', 'l_foot', 'foot_l', 'ankle_l'],
        'foot_R': ['rightfoot', 'right_foot', 'r_foot', 'foot_r', 'ankle_r'],
        'toe_L': ['lefttoe', 'left_toe', 'l_toe', 'toe_l'],
        'toe_R': ['righttoe', 'right_toe', 'r_toe', 'toe_r'],
    }
    for key, patterns_list in patterns.items():
        for idx, name_lower in name_lower_map.items():
            for pattern in patterns_list:
                if pattern in name_lower:
                    key_bones[key] = idx
                    break
            if key_bones[key] is not None:
                break
    finger_patterns = ['thumb', 'index', 'middle', 'ring', 'pinky', 'little']
    for idx, name_lower in name_lower_map.items():
        for fp in finger_patterns:
            if fp in name_lower:
                key_bones['fingers'].append(idx)
                break
    return key_bones


def print_hierarchy(joint_nodes, children_map, root_indices, indent=0, output_lines=None):
    if output_lines is None:
        output_lines = []
    for root_idx in root_indices:
        node = joint_nodes[root_idx]
        name = node.get('name', f'bone_{root_idx}')
        prefix = '  ' * indent
        output_lines.append(f"{prefix}+ {name} (index: {root_idx}, children: {len(children_map.get(root_idx, []))})")
        print_hierarchy(joint_nodes, children_map, children_map.get(root_idx, []), indent + 1, output_lines)
    return output_lines


def main():
    glb_path = Path(__file__).parent.parent / 'Pria.glb'
    if not glb_path.exists():
        print(f"File not found: {glb_path}")
        sys.exit(1)
    print(f"Reading GLB: {glb_path}")
    gltf_data = read_glb_header(glb_path)
    if not gltf_data:
        print("Failed to read GLB")
        sys.exit(1)
    hierarchy, all_nodes = build_bone_hierarchy(gltf_data)
    if not hierarchy:
        print("No skin/skeleton found in GLB")
        sys.exit(1)
    joint_nodes = hierarchy['joint_nodes']
    children_map = hierarchy['children_map']
    root_indices = hierarchy['root_indices']
    print(f"\nFound {len(joint_nodes)} bones in skeleton")
    print(f"Root bones: {root_indices}")
    conventions = detect_naming_convention(joint_nodes)
    print(f"\nNaming convention(s): {', '.join(conventions)}")
    key_bones = find_key_bones(joint_nodes)
    print("\nKey bones found:")
    for key, idx in key_bones.items():
        if key == 'fingers':
            print(f"  {key}: {len(idx)} bones")
        elif idx is not None:
            name = joint_nodes[idx].get('name', f'bone_{idx}')
            print(f"  {key}: {name} (index: {idx})")
        else:
            print(f"  {key}: NOT FOUND")
    print("\n=== BONE HIERARCHY ===")
    lines = print_hierarchy(joint_nodes, children_map, root_indices)
    for line in lines:
        print(line)
    docs_dir = Path(__file__).parent.parent / 'docs'
    docs_dir.mkdir(exist_ok=True)
    with open(docs_dir / 'bones.md', 'w', encoding='utf-8') as f:
        f.write("# Bone Hierarchy - Pria.glb\n\n")
        f.write(f"**Total bones:** {len(joint_nodes)}\n")
        f.write(f"**Naming convention:** {', '.join(conventions)}\n\n")
        f.write("## Key Bones Mapping\n\n")
        f.write("| Role | Bone Name | Index |\n")
        f.write("|------|-----------|-------|\n")
        for key, idx in key_bones.items():
            if key == 'fingers':
                f.write(f"| {key} | {len(idx)} bones | - |\n")
            elif idx is not None:
                name = joint_nodes[idx].get('name', f'bone_{idx}')
                f.write(f"| {key} | {name} | {idx} |\n")
            else:
                f.write(f"| {key} | NOT FOUND | - |\n")
        f.write("\n## Full Hierarchy\n\n")
        f.write("```\n")
        for line in lines:
            f.write(line + "\n")
        f.write("```\n")
        f.write("\n## All Joint Names\n\n")
        f.write("| Index | Name |\n")
        f.write("|-------|------|\n")
        for idx in sorted(joint_nodes.keys()):
            name = joint_nodes[idx].get('name', f'bone_{idx}')
            f.write(f"| {idx} | {name} |\n")
    print(f"\nOutput written to {docs_dir / 'bones.md'}")


if __name__ == '__main__':
    main()
