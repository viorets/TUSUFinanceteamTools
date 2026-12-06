openthai22/ = OpenThai 2.2 OCR Text by iApp Technology, v2.2.1 (https://huggingface.co/iapp/OpenThai2.2-OCR-Text-20261127),
Apache License 2.0. Derived from PaddleOCR (PP-OCRv6_tiny_det, PP-OCRv6_tiny_rec, th_PP-OCRv5_mobile_rec character
list), Copyright (c) PaddlePaddle Authors, Apache License 2.0. judge9.onnx was trained by iApp (Apache-2.0). See
openthai22/NOTICE. All files as published, SHA-256 checked against the repo's SHA256SUMS on 3 Dec 2026. det.onnx, rec.onnx,
rec2.onnx and the character list are the same as in 2.1.4 (the list's line endings differ); judge9.onnx (old-style ๙) is
new in 2.2.1. The optional dewarp models (2.2.0) are not used. Used by js/pdf-ocr.js.

words_th.txt = Thai word list from PyThaiNLP (https://github.com/PyThaiNLP/pythainlp, pythainlp/corpus/words_th.txt),
CC0 1.0 Universal Public Domain Dedication (pythainlp/corpus/corpus_license.md). Used by js/thai-check.js to check OCR words.

words_freq.txt = Thai word counts from PyThaiNLP (https://github.com/PyThaiNLP/pythainlp, pythainlp/corpus/tnc_freq.txt, from the
Thai National Corpus), only words counted 2 or more times (39,206 words), CC0 1.0 Universal Public Domain Dedication
(pythainlp/corpus/corpus_license.md). Used by js/thai-lm.js to choose between letters the OCR model was unsure of.
