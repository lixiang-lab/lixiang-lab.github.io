const person = {
  "@id": "https://lixiang-lab.github.io/#xiang-li",
  "@type": "Person",
  name: "Xiang Li",
  alternateName: "李翔",
  url: "https://lixiang-lab.github.io/",
  sameAs: [
    "https://orcid.org/0000-0001-6933-6491",
    "https://scholar.google.com/citations?user=36TlszoAAAAJ&hl=en",
    "https://dblp.org/pid/40/1491-110.html",
    "https://github.com/lixiang-lab",
  ],
};

const nanjing = {
  "@type": "CollegeOrUniversity",
  name: "Nanjing University",
  alternateName: "南京大学",
  url: "https://www.nju.edu.cn/",
};
const nanchang = {
  "@type": "CollegeOrUniversity",
  name: "Nanchang University",
  alternateName: "南昌大学",
  url: "https://www.ncu.edu.cn/",
};

export default {
  about: {
    ogTitle: "Xiang Li (李翔)",
    description: "李翔（Xiang Li）的学术主页。南京大学电子科学与工程学院博士研究生，本科毕业于南昌大学高等研究院，专业为材料物理。研究方向包括 GPU 并行计算、高性能图像处理和大规模向量检索。",
    schema: {
      "@context": "https://schema.org",
      "@type": "ProfilePage",
      url: person.url,
      mainEntity: {
        ...person,
        affiliation: nanjing,
        alumniOf: nanchang,
        knowsAbout: ["GPU parallel computing", "High-performance image processing", "Approximate nearest neighbor search"],
      },
    },
  },
  experience: {
    ogTitle: "Xiang Li (李翔) | Experience",
    description: "李翔（Xiang Li）于2018年由南昌大学材料科学与工程学院按材料类录取，2019年增补进入高等研究院2018级本硕实验班，专业为材料物理。2022年进入南京大学攻读博士学位，后赴东京科学大学访问研究。",
    schema: {
      "@context": "https://schema.org",
      "@type": "WebPage",
      about: {
        ...person,
        alumniOf: nanchang,
        affiliation: [nanjing, {
          "@type": "CollegeOrUniversity",
          name: "Institute of Science Tokyo",
          alternateName: "东京科学大学",
          url: "https://www.isct.ac.jp/en",
        }],
      },
    },
  },
  publications: {
    ogTitle: "Xiang Li (李翔) | Publications",
    description: "南京大学李翔（Xiang Li）的学术论文，涵盖嵌入式 GPU 计算、图像特征提取与三维图像去噪，附论文链接和 BibTeX 引用。",
    schema: { "@context": "https://schema.org", "@type": "CollectionPage", about: person },
  },
  service: {
    ogTitle: "Xiang Li (李翔) | Academic Service",
    description: "李翔（Xiang Li）的学术服务记录，包括 IEEE ICRA 会议及 ACM TACO、TECS、TOPC 等期刊的审稿工作。",
    schema: { "@context": "https://schema.org", "@type": "WebPage", about: person },
  },
};
