"""Builds the files the app uses to recognise what a clip shows (clip-studio-web/lib/recognise.ts).

    pip install numpy onnx onnxruntime "tokenizers<1" safetensors
    python tools/caption-ai/build.py <folder with the TinyCLIP files>

Download config.json, tokenizer.json and model.safetensors from
https://huggingface.co/wkcn/TinyCLIP-ViT-8M-16-Text-3M-YFCC15M (MIT licence) into that folder.

Run it again after changing lib/subjects.json. It writes, in clip-studio-web/public/models:
  tinyclip-vision.onnx  the picture half of the model, with 8-bit weights
  subjects.bin          one 512-number vector (float32) per subject, from the text half
"""
import json, sys
from pathlib import Path
import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper
from onnxruntime.quantization import QuantType, quantize_dynamic
from safetensors.numpy import load_file
from tokenizers import Tokenizer

src = Path(sys.argv[1])
web = Path(__file__).resolve().parents[2] / "clip-studio-web"
out = web / "public/models"
out.mkdir(parents=True, exist_ok=True)
W = {k: v.astype(np.float32) for k, v in load_file(src / "model.safetensors").items() if v.dtype.kind == "f"}
DIM, HEADS, EPS = 256, 4, 1e-5


# ---------------------------------------------------------------- picture half, as an ONNX graph
nodes, weights = [], []

def const(name, value):
    weights.append(numpy_helper.from_array(np.asarray(value), name))
    return name

def op(kind, inputs, **attrs):
    name = f"n{len(nodes)}"
    nodes.append(helper.make_node(kind, inputs, [name], name=name, **attrs))
    return name

def norm(x, key):
    return op("LayerNormalization", [x, const(key + ".w", W[key + ".weight"]), const(key + ".b", W[key + ".bias"])], epsilon=EPS)

def dense(x, key):
    y = op("MatMul", [x, const(key + ".w", W[key + ".weight"].T)])
    return op("Add", [y, const(key + ".b", W[key + ".bias"])])

def vision_model():
    v = "vision_model."
    patches = op("Conv", ["image", const("patch", W[v + "embeddings.patch_embedding.weight"])], strides=[16, 16], kernel_shape=[16, 16])
    x = op("Transpose", [op("Reshape", [patches, const("flat", np.array([0, DIM, -1]))])], perm=[0, 2, 1])
    batch = op("Shape", ["image"], start=0, end=1)
    shape = op("Concat", [batch, const("one_dim", np.array([1, DIM]))], axis=0)
    cls = op("Expand", [const("cls", W[v + "embeddings.class_embedding"].reshape(1, 1, DIM)), shape])
    x = op("Concat", [cls, x], axis=1)
    x = norm(op("Add", [x, const("pos", W[v + "embeddings.position_embedding.weight"][None])]), v + "pre_layrnorm")
    split, join = const("split", np.array([0, 0, HEADS, DIM // HEADS])), const("join", np.array([0, 0, DIM]))
    scale = const("scale", np.float32((DIM // HEADS) ** -0.5))
    for i in range(10):
        k = f"{v}encoder.layers.{i}."
        h = norm(x, k + "layer_norm1")
        q, key, val = (op("Reshape", [dense(h, f"{k}self_attn.{p}_proj"), split]) for p in "qkv")
        att = op("MatMul", [op("Transpose", [q], perm=[0, 2, 1, 3]), op("Transpose", [key], perm=[0, 2, 3, 1])])
        att = op("Softmax", [op("Mul", [att, scale])], axis=-1)
        h = op("Transpose", [op("MatMul", [att, op("Transpose", [val], perm=[0, 2, 1, 3])])], perm=[0, 2, 1, 3])
        x = op("Add", [x, dense(op("Reshape", [h, join]), k + "self_attn.out_proj")])
        h = op("Gelu", [dense(norm(x, k + "layer_norm2"), k + "mlp.fc1")])
        x = op("Add", [x, dense(h, k + "mlp.fc2")])
    x = norm(op("Gather", [x, const("first", np.int64(0))], axis=1), v + "post_layernorm")
    nodes.append(helper.make_node("MatMul", [x, const("proj", W["visual_projection.weight"].T)], ["embedding"]))
    graph = helper.make_graph(
        nodes, "tinyclip-vision",
        [helper.make_tensor_value_info("image", TensorProto.FLOAT, ["n", 3, 224, 224])],
        [helper.make_tensor_value_info("embedding", TensorProto.FLOAT, ["n", 512])], weights)
    model = helper.make_model(graph, opset_imports=[helper.make_opsetid("", 20)], ir_version=9)
    onnx.checker.check_model(model)
    return model


# ---------------------------------------------------------------- text half, run here once
def gelu(x):
    from math import erf
    return x * 0.5 * (1 + np.vectorize(erf)(x / np.sqrt(2)))

def ln(x, key):
    m, s = x.mean(-1, keepdims=True), x.var(-1, keepdims=True)
    return (x - m) / np.sqrt(s + EPS) * W[key + ".weight"] + W[key + ".bias"]

def fc(x, key):
    return x @ W[key + ".weight"].T + W[key + ".bias"]

def embed_text(tokens):
    t = "text_model."
    x = W[t + "embeddings.token_embedding.weight"][tokens] + W[t + "embeddings.position_embedding.weight"][: len(tokens)]
    mask = np.triu(np.full((len(tokens),) * 2, -np.inf), 1)
    for i in range(3):
        k = f"{t}encoder.layers.{i}."
        h = ln(x, k + "layer_norm1")
        q, key, val = (fc(h, f"{k}self_attn.{p}_proj").reshape(-1, HEADS, DIM // HEADS).transpose(1, 0, 2) for p in "qkv")
        att = q @ key.transpose(0, 2, 1) * (DIM // HEADS) ** -0.5 + mask
        att = np.exp(att - att.max(-1, keepdims=True))
        att /= att.sum(-1, keepdims=True)
        x = x + fc((att @ val).transpose(1, 0, 2).reshape(-1, DIM), k + "self_attn.out_proj")
        x = x + fc(gelu(fc(ln(x, k + "layer_norm2"), k + "mlp.fc1")), k + "mlp.fc2")
    y = ln(x, t + "final_layer_norm")[-1] @ W["text_projection.weight"].T
    return y / np.linalg.norm(y)


onnx.save(vision_model(), src / "vision.onnx")
quantize_dynamic(src / "vision.onnx", out / "tinyclip-vision.onnx", weight_type=QuantType.QUInt8, op_types_to_quantize=["MatMul"])

tokenizer = Tokenizer.from_file(str(src / "tokenizer.json"))
rows = []
for subject in json.loads((web / "lib/subjects.json").read_text()):
    prompts = [p.format(s) for s in subject["looks"] for p in ("a photo of {}.", "a video of {}.", "{}")]
    row = np.mean([embed_text(tokenizer.encode(p).ids) for p in prompts], 0)
    rows.append(row / np.linalg.norm(row))
np.asarray(rows, dtype="<f4").tofile(out / "subjects.bin")
print(f"{len(rows)} subjects, model {(out / 'tinyclip-vision.onnx').stat().st_size / 1e6:.1f} MB")
