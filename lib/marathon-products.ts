import type { CatalogProduct } from "@/lib/catalog";

export const popupName = "피니시 라인 팝업";

export const marathonProducts = [
  {
    id: "65ed00000000000000000001", name: "피니시 라인 러닝 티셔츠", price: 29000, stock: 24,
    category: "popup", subtitle: "선샤인 옐로 · M",
    description: "가슴에 해 캐릭터를 넣은 반팔 러닝 티셔츠입니다.",
    image: "/store/marathon/race-shirt.webp",
    specs: [["사이즈", "M"], ["소재", "폴리에스터"]],
  },
  {
    id: "65ed00000000000000000002", name: "피니시 라인 러닝캡", price: 22000, stock: 30,
    category: "popup", subtitle: "포레스트 그린 · 뒷면 조절",
    description: "통기 구멍과 크기 조절 스트랩을 갖춘 러닝캡입니다.",
    image: "/store/marathon/running-cap.webp",
    specs: [["색상", "포레스트 그린"], ["둘레", "54–60 cm"]],
  },
  {
    id: "65ed00000000000000000003", name: "피니시 라인 러닝 양말", price: 9000, stock: 45,
    category: "popup", subtitle: "화이트 · 레드·옐로 스트라이프",
    description: "뒤꿈치와 발바닥에 쿠션을 넣은 러닝 크루 삭스 한 켤레입니다.",
    image: "/store/marathon/crew-socks.webp",
    specs: [["사이즈", "230–270 mm"], ["구성", "한 켤레"]],
  },
  {
    id: "65ed00000000000000000004", name: "그린 웨이브 소프트 플라스크", price: 16000, stock: 24,
    category: "popup", subtitle: "500 mL · 옐로 캡",
    description: "내용물이 줄면 접어 러닝 조끼나 가방에 보관할 수 있는 물병입니다.",
    image: "/store/marathon/soft-flask.webp",
    specs: [["용량", "500 mL"], ["소재", "TPU"]],
  },
  {
    id: "65ed00000000000000000005", name: "레드 페이스 러닝 벨트", price: 19000, stock: 20,
    category: "popup", subtitle: "하트 레드 · 지퍼 포켓",
    description: "러닝 중 휴대폰과 열쇠를 넣을 수 있는 크기 조절형 허리 벨트입니다.",
    image: "/store/marathon/waist-belt.webp",
    specs: [["허리둘레", "64–105 cm"], ["수납", "앞 지퍼 포켓"]],
  },
  {
    id: "65ed00000000000000000006", name: "선샤인 스포츠 타월", price: 12000, stock: 36,
    category: "popup", subtitle: "옐로 · 그린 테두리",
    description: "러닝 중 땀을 닦거나 완주 뒤 어깨에 걸칠 수 있는 스포츠 타월입니다.",
    image: "/store/marathon/sport-towel.webp",
    specs: [["크기", "30 × 80 cm"], ["소재", "극세사"]],
  },
  {
    id: "65ed00000000000000000007", name: "하트 레드 배번호 자석 클립", price: 7000, stock: 35,
    category: "popup", subtitle: "레드 자석 4쌍",
    description: "러닝 상의에 구멍을 내지 않고 배번호를 고정하는 자석 클립입니다.",
    image: "/store/marathon/bib-clips.webp",
    specs: [["구성", "클립 4쌍"], ["고정 방식", "자석"]],
  },
  {
    id: "65ed00000000000000000008", name: "피니시 라인 완주 기념 메달", price: 15000, stock: 30,
    category: "popup", subtitle: "골드 메달 · 레드 리본",
    description: "해 캐릭터를 새긴 완주 기념품입니다.",
    image: "/store/marathon/finisher-medal.webp",
    specs: [["지름", "55 mm"], ["구성", "메달과 목걸이 리본"]],
  },
  {
    id: "65ed00000000000000000009", name: "피니시 라인 러닝 기어백", price: 17000, stock: 22,
    category: "popup", subtitle: "포레스트 그린 · 조임끈",
    description: "러닝 전후 여벌 옷과 타월을 담을 수 있는 드로스트링 기어백입니다.",
    image: "/store/marathon/gear-bag.webp",
    specs: [["크기", "34 × 42 cm"], ["여밈", "조임끈"]],
  },
  {
    id: "65ed0000000000000000000a", name: "선그린 러닝 선글라스", price: 32000, stock: 18,
    category: "popup", subtitle: "그린 프레임 · 스모크 렌즈",
    description: "마스코트의 초록 선글라스에서 색을 가져온 랩어라운드 러닝 선글라스입니다.",
    image: "/store/marathon/sport-glasses.webp",
    specs: [["프레임", "포레스트 그린"], ["렌즈 색상", "스모크"]],
  },
  {
    id: "65ed0000000000000000000b", name: "선웨이 러닝 헤드밴드", price: 8000, stock: 32,
    category: "popup", subtitle: "그린·옐로 · 스트레치",
    description: "땀과 머리카락이 얼굴로 떨어지는 것을 줄이는 신축성 헤드밴드입니다.",
    image: "/store/marathon/headband.webp",
    specs: [["폭", "약 5 cm"], ["사이즈", "프리"]],
  },
  {
    id: "65ed0000000000000000000c", name: "피니시 라인 러닝 스티커 팩", price: 5000, stock: 50,
    category: "popup", subtitle: "해 캐릭터 · 하트 · 러닝화",
    description: "물병이나 러닝 기록장을 꾸밀 수 있는 러닝 스티커 팩입니다.",
    image: "/store/marathon/sticker-set.webp",
    specs: [["구성", "스티커 5장"], ["마감", "무광"]],
  },
] satisfies CatalogProduct[];

export const popupProductIds = marathonProducts.map(({ id }) => id);
const marathonProductIds = new Set(popupProductIds);

export function isMarathonProduct(id: string) {
  return marathonProductIds.has(id.toLowerCase());
}

export function popupProductDisplayName(id: string, name: string) {
  // Normalize the former prefix on inventory records and historical order lines.
  const previousPrefix = "선하트 ";
  if (isMarathonProduct(id) && name.startsWith(previousPrefix)) {
    return "피니시 라인 " + name.slice(previousPrefix.length);
  }
  return name;
}
