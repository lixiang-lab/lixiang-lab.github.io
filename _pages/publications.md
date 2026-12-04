---
layout: academic
title: "Publications"
heading_object: book
heading_object_label: "Open book"
heading_object_toggle: true
permalink: /publications/
---

<div class="pub-list">
  <article class="pub-item" id="embedded-gpu-aggregation" aria-labelledby="title-embedded-gpu-aggregation">
    <div class="pub-title-line">
      <span class="pub-badge" aria-hidden="true">TACO</span>
      <h2 class="pub-title" id="title-embedded-gpu-aggregation">An Embedded GPU Execution Framework for Rectangular Window-Based Local Aggregation</h2>
    </div>
    <p class="pub-authors"><strong>Xiang Li</strong>, Qiong Chang, Ziyang Yu, Yun Li, Jun Miyazaki</p>
    <p class="pub-summary">Reuses partial sums across sliding windows to avoid building a full-image summed-area table.</p>
    <div class="pub-meta">
      <p class="pub-citation"><span class="pub-venue-full">ACM Transactions on Architecture and Code Optimization</span><span class="pub-venue-short">TACO</span> · 2026 · Published online · <strong>CCF A</strong></p>
      <div class="pub-actions">
        <a class="pub-link glass-control glass-option" href="https://doi.org/10.1145/3871077" target="_blank" rel="noopener noreferrer" aria-describedby="title-embedded-gpu-aggregation">Paper</a>
        <button type="button" class="pub-link glass-control glass-option" data-copy-bib="bib-taco26" aria-label="Copy BibTeX" aria-describedby="title-embedded-gpu-aggregation">Bib</button>
      </div>
    </div>
    <pre class="bibtex" id="bib-taco26" hidden>
@article{li2026nestagg,
  author    = {Li, Xiang and Chang, Qiong and Yu, Ziyang and Li, Yun and Miyazaki, Jun},
  title     = "An Embedded {GPU} Execution Framework for Rectangular Window-Based Local Aggregation",
  journal   = {ACM Transactions on Architecture and Code Optimization},
  year      = {2026},
  month     = dec,
  doi       = {10.1145/3871077},
  url       = {https://doi.org/10.1145/3871077},
  note      = {Published online},
  publisher = {Association for Computing Machinery}
}
    </pre>
  </article>

  <article class="pub-item" id="3d-gnlm" aria-labelledby="title-3d-gnlm">
    <div class="pub-title-line">
      <span class="pub-badge" aria-hidden="true">TACO</span>
      <h2 class="pub-title" id="title-3d-gnlm">3D GNLM: Efficient 3D Non-Local Means Kernel with Nested Reuse Strategies for Embedded GPUs</h2>
    </div>
    <p class="pub-authors"><strong>Xiang Li</strong>, Qiong Chang, Yun Li, Jun Miyazaki</p>
    <p class="pub-summary">Reuses computations across columns, rows, and channels to accelerate 3D denoising on embedded GPUs.</p>
    <div class="pub-meta">
      <p class="pub-citation"><span class="pub-venue-full">ACM Transactions on Architecture and Code Optimization</span><span class="pub-venue-short">TACO</span> · 2025 · <strong>CCF A</strong></p>
      <div class="pub-actions">
        <a class="pub-link glass-control glass-option" href="https://dl.acm.org/doi/10.1145/3744909" target="_blank" rel="noopener noreferrer" aria-describedby="title-3d-gnlm">Paper</a>
        <button type="button" class="pub-link glass-control glass-option" data-copy-bib="bib-taco25" aria-label="Copy BibTeX" aria-describedby="title-3d-gnlm">Bib</button>
        <a class="pub-link glass-control glass-option" href="https://github.com/lixiang-lab/3D-GNLM" target="_blank" rel="noopener noreferrer" aria-describedby="title-3d-gnlm">Code</a>
      </div>
    </div>
    <pre class="bibtex" id="bib-taco25" hidden>
@article{li2025gnlm,
  author    = {Li, Xiang and Chang, Qiong and Li, Yun and Miyazaki, Jun},
  title     = "{3D GNLM}: Efficient {3D} Non-Local Means Kernel with Nested Reuse Strategies for Embedded {GPUs}",
  journal   = {ACM Transactions on Architecture and Code Optimization},
  year      = {2025},
  month     = sep,
  volume    = {22},
  number    = {3},
  pages     = {1--22},
  articleno = {90},
  numpages  = {22},
  issn      = {1544-3566},
  eissn     = {1544-3973},
  doi       = {10.1145/3744909},
  url       = {https://doi.org/10.1145/3744909},
  publisher = {Association for Computing Machinery},
  address   = {New York, NY, USA}
}
    </pre>
  </article>

  <article class="pub-item" id="faster-than-fast" aria-labelledby="title-faster-than-fast">
    <div class="pub-title-line">
      <span class="pub-badge" aria-hidden="true">TECS</span>
      <h2 class="pub-title" id="title-faster-than-fast">Faster than Fast: Accelerating Oriented FAST Feature Detection on Low-end Embedded GPUs</h2>
    </div>
    <p class="pub-authors">Qiong Chang, Xinyuan Chen, <strong>Xiang Li</strong>, Weimin Wang, Jun Miyazaki</p>
    <div class="pub-meta">
      <p class="pub-citation"><span class="pub-venue-full">ACM Transactions on Embedded Computing Systems</span><span class="pub-venue-short">TECS</span> · 2025 · CCF B</p>
      <div class="pub-actions">
        <a class="pub-link glass-control glass-option" href="https://dl.acm.org/doi/10.1145/3725217" target="_blank" rel="noopener noreferrer" aria-describedby="title-faster-than-fast">Paper</a>
        <button type="button" class="pub-link glass-control glass-option" data-copy-bib="bib-tecs25" aria-label="Copy BibTeX" aria-describedby="title-faster-than-fast">Bib</button>
        <a class="pub-link glass-control glass-option" href="https://github.com/changqiong/FasterThanFast" target="_blank" rel="noopener noreferrer" aria-describedby="title-faster-than-fast">Code</a>
      </div>
    </div>
    <pre class="bibtex" id="bib-tecs25" hidden>
@article{chang2025fast,
  author    = {Chang, Qiong and Chen, Xinyuan and Li, Xiang and Wang, Weimin and Miyazaki, Jun},
  title     = "Faster than Fast: Accelerating Oriented {FAST} Feature Detection on Low-end Embedded {GPUs}",
  journal   = {ACM Transactions on Embedded Computing Systems},
  year      = {2025},
  month     = apr,
  volume    = {24},
  number    = {3},
  pages     = {1--22},
  articleno = {40},
  numpages  = {22},
  issn      = {1539-9087},
  eissn     = {1558-3465},
  doi       = {10.1145/3725217},
  url       = {https://doi.org/10.1145/3725217},
  publisher = {Association for Computing Machinery},
  address   = {New York, NY, USA}
}
    </pre>
  </article>

  <article class="pub-item" id="non-local-means" aria-labelledby="title-non-local-means">
    <div class="pub-title-line">
      <span class="pub-badge" aria-hidden="true">GPGPU 25</span>
      <h2 class="pub-title" id="title-non-local-means">Efficient Parallel Implementation of Non-Local Means Algorithm on GPU</h2>
    </div>
    <p class="pub-authors"><strong>Xiang Li</strong>, Qiong Chang, Yun Li, Jun Miyazaki</p>
    <div class="pub-meta">
      <p class="pub-citation"><span class="pub-venue-full">Workshop on General Purpose Processing Using GPU</span><span class="pub-venue-short">GPGPU</span> · 2025</p>
      <div class="pub-actions">
        <a class="pub-link glass-control glass-option" href="https://dl.acm.org/doi/10.1145/3725798.3725807" target="_blank" rel="noopener noreferrer" aria-describedby="title-non-local-means">Paper</a>
        <button type="button" class="pub-link glass-control glass-option" data-copy-bib="bib-gpgpu25" aria-label="Copy BibTeX" aria-describedby="title-non-local-means">Bib</button>
        <a class="pub-link glass-control glass-option" href="https://github.com/lixiang-lab/3D-GNLM/tree/main/2D%20NLM/11x11" target="_blank" rel="noopener noreferrer" aria-describedby="title-non-local-means">Code</a>
      </div>
    </div>
    <pre class="bibtex" id="bib-gpgpu25" hidden>
@inproceedings{li2025nlm,
  author    = {Li, Xiang and Chang, Qiong and Li, Yun and Miyazaki, Jun},
  title     = "Efficient Parallel Implementation of Non-Local Means Algorithm on {GPU}",
  booktitle = {Proceedings of the 17th Workshop on General Purpose Processing Using {GPU}},
  series    = "{GPGPU} '25",
  year      = {2025},
  month     = mar,
  pages     = {55--61},
  doi       = {10.1145/3725798.3725807},
  url       = {https://doi.org/10.1145/3725798.3725807},
  publisher = {Association for Computing Machinery},
  address   = {New York, NY, USA}
}
    </pre>
  </article>

  <article class="pub-item" id="gist-descriptor" aria-labelledby="title-gist-descriptor">
    <div class="pub-title-line">
      <span class="pub-badge" aria-hidden="true">TACO</span>
      <h2 class="pub-title" id="title-gist-descriptor">An Optimized GPU Implementation for GIST Descriptor</h2>
    </div>
    <p class="pub-authors"><strong>Xiang Li</strong>, Qiong Chang, Aolong Zha, Shijie Chang, Yun Li, Jun Miyazaki</p>
    <div class="pub-meta">
      <p class="pub-citation"><span class="pub-venue-full">ACM Transactions on Architecture and Code Optimization</span><span class="pub-venue-short">TACO</span> · 2024 · <strong>CCF A</strong></p>
      <div class="pub-actions">
        <a class="pub-link glass-control glass-option" href="https://dl.acm.org/doi/10.1145/3689339" target="_blank" rel="noopener noreferrer" aria-describedby="title-gist-descriptor">Paper</a>
        <button type="button" class="pub-link glass-control glass-option" data-copy-bib="bib-taco24" aria-label="Copy BibTeX" aria-describedby="title-gist-descriptor">Bib</button>
      </div>
    </div>
    <pre class="bibtex" id="bib-taco24" hidden>
@article{li2024gist,
  author    = {Li, Xiang and Chang, Qiong and Zha, Aolong and Chang, Shijie and Li, Yun and Miyazaki, Jun},
  title     = "An Optimized {GPU} Implementation for {GIST} Descriptor",
  journal   = {ACM Transactions on Architecture and Code Optimization},
  year      = {2024},
  month     = nov,
  volume    = {21},
  number    = {4},
  pages     = {1--24},
  articleno = {78},
  numpages  = {24},
  issn      = {1544-3566},
  eissn     = {1544-3973},
  doi       = {10.1145/3689339},
  url       = {https://doi.org/10.1145/3689339},
  publisher = {Association for Computing Machinery},
  address   = {New York, NY, USA}
}
    </pre>
  </article>

  <article class="pub-item" id="sobel-gpu" aria-labelledby="title-sobel-gpu">
    <div class="pub-title-line">
      <span class="pub-badge" aria-hidden="true">JPDC</span>
      <h2 class="pub-title" id="title-sobel-gpu">Multi-directional Sobel Operator Kernel on GPUs</h2>
    </div>
    <p class="pub-authors">Qiong Chang, <strong>Xiang Li</strong>, Yun Li, Jun Miyazaki</p>
    <div class="pub-meta">
      <p class="pub-citation"><span class="pub-venue-full">Journal of Parallel and Distributed Computing</span><span class="pub-venue-short">JPDC</span> · 2023 · CCF B</p>
      <div class="pub-actions">
        <a class="pub-link glass-control glass-option" href="https://www.sciencedirect.com/science/article/pii/S0743731523000400" target="_blank" rel="noopener noreferrer" aria-describedby="title-sobel-gpu">Paper</a>
        <button type="button" class="pub-link glass-control glass-option" data-copy-bib="bib-jpdc23" aria-label="Copy BibTeX" aria-describedby="title-sobel-gpu">Bib</button>
        <a class="pub-link glass-control glass-option" href="https://github.com/changqiong/SobelGPU_5x5" target="_blank" rel="noopener noreferrer" aria-describedby="title-sobel-gpu">Code</a>
      </div>
    </div>
    <pre class="bibtex" id="bib-jpdc23" hidden>
@article{chang2023sobel,
  author    = {Chang, Qiong and Li, Xiang and Li, Yun and Miyazaki, Jun},
  title     = "Multi-directional {Sobel} operator kernel on {GPUs}",
  journal   = {Journal of Parallel and Distributed Computing},
  year      = {2023},
  month     = jul,
  volume    = {177},
  pages     = {160--170},
  issn      = {0743-7315},
  doi       = {10.1016/j.jpdc.2023.03.004},
  url       = {https://doi.org/10.1016/j.jpdc.2023.03.004},
  publisher = {Elsevier BV}
}
    </pre>
  </article>

  <article class="pub-item" id="stereovae" aria-labelledby="title-stereovae">
    <div class="pub-title-line">
      <span class="pub-badge" aria-hidden="true">ICRA 23</span>
      <h2 class="pub-title" id="title-stereovae">StereoVAE: A Lightweight Stereo-Matching System Using Embedded GPUs</h2>
    </div>
    <p class="pub-authors">Qiong Chang, <strong>Xiang Li</strong>, Xin Xu, Xin Liu, Yun Li, Jun Miyazaki</p>
    <div class="pub-meta">
      <p class="pub-citation"><span class="pub-venue-full">IEEE International Conference on Robotics and Automation</span><span class="pub-venue-short">ICRA</span> · 2023 · CCF B</p>
      <div class="pub-actions">
        <a class="pub-link glass-control glass-option" href="https://ieeexplore.ieee.org/document/10160441/" target="_blank" rel="noopener noreferrer" aria-describedby="title-stereovae">Paper</a>
        <button type="button" class="pub-link glass-control glass-option" data-copy-bib="bib-icra23" aria-label="Copy BibTeX" aria-describedby="title-stereovae">Bib</button>
      </div>
    </div>
    <pre class="bibtex" id="bib-icra23" hidden>
@inproceedings{chang2023stereovae,
  author    = {Chang, Qiong and Li, Xiang and Xu, Xin and Liu, Xin and Li, Yun and Miyazaki, Jun},
  title     = "{StereoVAE}: A lightweight stereo-matching system using embedded {GPUs}",
  booktitle = {2023 {IEEE} International Conference on Robotics and Automation ({ICRA})},
  year      = {2023},
  month     = may,
  pages     = {1982--1988},
  doi       = {10.1109/ICRA48891.2023.10160441},
  url       = {https://doi.org/10.1109/ICRA48891.2023.10160441},
  publisher = {IEEE}
}
    </pre>
  </article>
  <article class="pub-item" id="iontronic-reservoir" aria-labelledby="title-iontronic-reservoir">
    <div class="pub-title-line">
      <span class="pub-badge" aria-hidden="true">Nat. Mater.</span>
      <h2 class="pub-title" id="title-iontronic-reservoir">An iontronic reservoir for highly robust neuromorphic prosthesis</h2>
    </div>
    <p class="pub-authors">Mengjiao Pei, Tian Gao, Li Liu, Wenlong Li, Haotian Long, Yifei Luo, Zhaogang Teng, Hangyuan Cui, <strong>Xiang Li</strong>, Qinyong Dai, Kailu Shi, Lesheng Qiao, Baocheng Peng, Qianye Xing, Manhua Wen, Mengtao Han, Zhenhua Wan, Yun Li<sup>*</sup>, Bin Xue<sup>*</sup>, Yi Cao, Yi Shi<sup>*</sup>, Qing Wan<sup>*</sup>, Xiaodong Chen<sup>*</sup>, Changjin Wan<sup>*</sup></p>
    <div class="pub-meta">
      <p class="pub-citation"><span class="pub-venue-full">Nature Materials</span><span class="pub-venue-short">Nat. Mater.</span> · 2026 · 25, 1199–1208</p>
      <div class="pub-actions">
        <a class="pub-link glass-control glass-option" href="https://www.nature.com/articles/s41563-026-02532-7" target="_blank" rel="noopener noreferrer" aria-describedby="title-iontronic-reservoir">Paper</a>
        <button type="button" class="pub-link glass-control glass-option" data-copy-bib="bib-natmat26" aria-label="Copy BibTeX" aria-describedby="title-iontronic-reservoir">Bib</button>
      </div>
    </div>
    <pre class="bibtex" id="bib-natmat26" hidden>
@article{pei2026iontronic,
  author    = {Pei, Mengjiao and Gao, Tian and Liu, Li and Li, Wenlong and Long, Haotian and Luo, Yifei and Teng, Zhaogang and Cui, Hangyuan and Li, Xiang and Dai, Qinyong and Shi, Kailu and Qiao, Lesheng and Peng, Baocheng and Xing, Qianye and Wen, Manhua and Han, Mengtao and Wan, Zhenhua and Li, Yun and Xue, Bin and Cao, Yi and Shi, Yi and Wan, Qing and Chen, Xiaodong and Wan, Changjin},
  title     = "An iontronic reservoir for highly robust neuromorphic prosthesis",
  journal   = {Nature Materials},
  year      = {2026},
  month     = jul,
  volume    = {25},
  number    = {7},
  pages     = {1199--1208},
  doi       = {10.1038/s41563-026-02532-7},
  url       = {https://doi.org/10.1038/s41563-026-02532-7},
  publisher = {Springer Nature}
}
    </pre>
  </article>

  <article class="pub-item" id="organic-liquid-crystal-phototransistors" aria-labelledby="title-organic-liquid-crystal-phototransistors">
    <div class="pub-title-line">
      <span class="pub-badge" aria-hidden="true">Adv. Mater.</span>
      <h2 class="pub-title" id="title-organic-liquid-crystal-phototransistors">Organic Liquid Crystals on Lewis-Acid Monopolar Polymer for Room-to-Low-Temperature High-Performance Phototransistors</h2>
    </div>
    <p class="pub-authors">Kuakua Lu, Yunfei Tian, Yiran Hou, Mengjiao Pei, Yating Li, Qingkai Zhang, Xiaoming Xu, Qinyong Dai, Xu Chen, <strong>Xiang Li</strong>, Gang Chen, Chunfeng Zhang, Qijing Wang<sup>*</sup>, Yi Shi, Yun Li<sup>*</sup></p>
    <div class="pub-meta">
      <p class="pub-citation"><span class="pub-venue-full">Advanced Materials</span><span class="pub-venue-short">Adv. Mater.</span> · 2026 · 38, e08498</p>
      <div class="pub-actions">
        <a class="pub-link glass-control glass-option" href="https://doi.org/10.1002/adma.202508498" target="_blank" rel="noopener noreferrer" aria-describedby="title-organic-liquid-crystal-phototransistors">Paper</a>
        <button type="button" class="pub-link glass-control glass-option" data-copy-bib="bib-adma26" aria-label="Copy BibTeX" aria-describedby="title-organic-liquid-crystal-phototransistors">Bib</button>
      </div>
    </div>
    <pre class="bibtex" id="bib-adma26" hidden>
@article{lu2026phototransistors,
  author    = {Lu, Kuakua and Tian, Yunfei and Hou, Yiran and Pei, Mengjiao and Li, Yating and Zhang, Qingkai and Xu, Xiaoming and Dai, Qinyong and Chen, Xu and Li, Xiang and Chen, Gang and Zhang, Chunfeng and Wang, Qijing and Shi, Yi and Li, Yun},
  title     = "Organic Liquid Crystals on {Lewis}-Acid Monopolar Polymer for Room-to-Low-Temperature High-Performance Phototransistors",
  journal   = {Advanced Materials},
  year      = {2026},
  month     = feb,
  volume    = {38},
  number    = {9},
  pages     = {e08498},
  doi       = {10.1002/adma.202508498},
  url       = {https://doi.org/10.1002/adma.202508498},
  publisher = {Wiley}
}
    </pre>
  </article>

  <article class="pub-item" id="cascaded-duplex-organic-memory" aria-labelledby="title-cascaded-duplex-organic-memory">
    <div class="pub-title-line">
      <span class="pub-badge" aria-hidden="true">AFM</span>
      <h2 class="pub-title" id="title-cascaded-duplex-organic-memory">A Cascaded Duplex Organic Vertical Memory with Learning Rate Scheduling for Efficient Artificial Neural Network Training</h2>
    </div>
    <p class="pub-authors">Qinyong Dai, Mengjiao Pei, Ziqian Hao, <strong>Xiang Li</strong>, Chao Ai, Yating Li, Kuakua Lu, Xu Chen, Qijing Wang, Changjin Wan<sup>*</sup>, Yun Li<sup>*</sup></p>
    <div class="pub-meta">
      <p class="pub-citation"><span class="pub-venue-full">Advanced Functional Materials</span><span class="pub-venue-short">Adv. Funct. Mater.</span> · 2025 · 35, 2419179</p>
      <div class="pub-actions">
        <a class="pub-link glass-control glass-option" href="https://doi.org/10.1002/adfm.202419179" target="_blank" rel="noopener noreferrer" aria-describedby="title-cascaded-duplex-organic-memory">Paper</a>
        <button type="button" class="pub-link glass-control glass-option" data-copy-bib="bib-adfm25" aria-label="Copy BibTeX" aria-describedby="title-cascaded-duplex-organic-memory">Bib</button>
      </div>
    </div>
    <pre class="bibtex" id="bib-adfm25" hidden>
@article{dai2025memory,
  author    = {Dai, Qinyong and Pei, Mengjiao and Hao, Ziqian and Li, Xiang and Ai, Chao and Li, Yating and Lu, Kuakua and Chen, Xu and Wang, Qijing and Wan, Changjin and Li, Yun},
  title     = "A Cascaded Duplex Organic Vertical Memory with Learning Rate Scheduling for Efficient Artificial Neural Network Training",
  journal   = {Advanced Functional Materials},
  year      = {2025},
  month     = may,
  volume    = {35},
  number    = {20},
  pages     = {2419179},
  doi       = {10.1002/adfm.202419179},
  url       = {https://doi.org/10.1002/adfm.202419179},
  publisher = {Wiley}
}
    </pre>
  </article>
</div>
<span id="publication-copy-status" class="visually-hidden" role="status"></span>
