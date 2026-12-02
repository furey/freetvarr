import Foundation

struct GuideDay: Decodable {
  let channels: [Channel]
  let programs: [String: [Programme]]
  let hiddenIds: [String]

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    channels = try container.decode([Lossy<Channel>].self, forKey: .channels).compactMap(\.element)
    let listed = try? container.decode([String: [Lossy<Programme>]].self, forKey: .programs)
    programs = (listed ?? [:]).mapValues { $0.compactMap(\.element) }
    hiddenIds = (try? container.decode([String].self, forKey: .hiddenIds)) ?? []
  }

  private enum CodingKeys: String, CodingKey {
    case channels, programs, hiddenIds
  }
}

struct Lossy<Element: Decodable>: Decodable {
  let element: Element?

  init(from decoder: Decoder) throws {
    element = try? Element(from: decoder)
  }
}

struct Channel: Decodable, Identifiable, Hashable {
  let id: String
  let number: Double?
  let name: String
  let hidden: Bool?
  let radio: Bool?

  var logoPath: String { "/api/epg/logo/\(id)?w=192" }

  var numberLabel: String? {
    guard let number else { return nil }
    return number == number.rounded() ? String(Int(number)) : String(number)
  }
}

struct Programme: Decodable, Hashable {
  let programId: String?
  let title: String
  let start: Double
  let end: Double
  let hasImage: Bool
  let synopsis: String?

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    let numericId = (try? container.decode(Int.self, forKey: .programId)).map(String.init)
    programId = numericId ?? (try? container.decode(String.self, forKey: .programId))
    title = (try? container.decode(String.self, forKey: .title)) ?? "Untitled"
    start = try container.decode(Double.self, forKey: .start)
    end = try container.decode(Double.self, forKey: .end)
    hasImage = (try? container.decode(Bool.self, forKey: .hasImage)) ?? false
    synopsis = try? container.decode(String.self, forKey: .synopsis)
  }

  var imagePath: String? {
    guard hasImage, let programId else { return nil }
    return "/api/epg/image/\(programId)?w=768"
  }

  private enum CodingKeys: String, CodingKey {
    case programId = "program_id"
    case title, start, end, synopsis
    case hasImage = "has_image"
  }

  func isOnAir(atMs nowMs: Double) -> Bool { start <= nowMs && nowMs < end }

  func progress(atMs nowMs: Double) -> Double {
    guard end > start else { return 0 }
    return min(max((nowMs - start) / (end - start), 0), 1)
  }
}

struct ChannelOnAir: Identifiable, Hashable {
  let channel: Channel
  let now: Programme?
  let next: Programme?

  var id: String { channel.id }

  var channelLabel: String {
    [channel.numberLabel, channel.name].compactMap { $0 }.joined(separator: " · ")
  }
}

struct LibraryShows: Decodable {
  let shows: [ShowSummary]

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    shows = try container.decode([Lossy<ShowSummary>].self, forKey: .shows).compactMap(\.element)
  }

  private enum CodingKeys: String, CodingKey {
    case shows
  }
}

struct ShowSummary: Decodable, Identifiable, Hashable {
  let key: String
  let title: String
  let kind: String
  let poster: String?
  let counts: ShowCounts

  var id: String { key }
  var isFilm: Bool { kind == "movie" }
  var encodedKey: String { key.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? key }

  var spokenSummary: String {
    let unwatched = counts.unwatched > 0 ? "\(counts.unwatched) unwatched" : "all watched"
    return isFilm ? "\(title), film, \(unwatched)" : "\(title), \(counts.total) recordings, \(unwatched)"
  }
}

struct ShowCounts: Decodable, Hashable {
  let total: Int
  let unwatched: Int
}

struct ShowDetail: Decodable {
  let key: String
  let title: String
  let kind: String
  let poster: String?
  let image: String?
  let seasons: [Season]
}

struct Season: Decodable, Identifiable {
  let season: Int?
  let episodes: [Episode]

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    season = try? container.decode(Int.self, forKey: .season)
    episodes = try container.decode([Lossy<Episode>].self, forKey: .episodes).compactMap(\.element)
  }

  private enum CodingKeys: String, CodingKey {
    case season, episodes
  }

  var id: Int { season ?? -1 }
  var heading: String { season.map { "Season \($0)" } ?? "Recordings" }
  var playableEpisodes: [Episode] { episodes.filter { $0.playable == true } }
}

struct Episode: Decodable, Identifiable, Hashable {
  let recordingId: String
  let title: String?
  let episodeTitle: String?
  let season: Int?
  let episode: Int?
  let durationS: Double?
  let synopsis: String?
  let image: String?
  let playable: Bool?
  let positionS: Double?
  let watched: Bool?

  var id: String { recordingId }

  var numberLabel: String? {
    switch (season, episode) {
    case let (season?, episode?): return "S\(season) E\(episode)"
    case let (nil, episode?): return "Episode \(episode)"
    default: return nil
    }
  }

  var heading: String { episodeTitle ?? title ?? "Recording" }

  var minutesLabel: String? { durationS.map { "\(Int(($0 / 60).rounded())) min" } }

  var minutesLeftLabel: String? {
    guard let positionS, let durationS, positionS > 0, durationS > positionS else { return nil }
    return "\(max(Int(((durationS - positionS) / 60).rounded()), 1)) min left"
  }

  var watchedFraction: Double? {
    guard let positionS, let durationS, durationS > 0, positionS > 0 else { return nil }
    return min(positionS / durationS, 1)
  }
}

struct SignInSummary: Decodable {
  let on: Bool
}

struct StreamStart: Decodable {
  let session: StreamSession
}

struct StreamSession: Decodable {
  let id: String
  let playlist: String
  let offset: Double?
}

struct Acknowledgement: Decodable {
  let ok: Bool?
}

struct ServerFailure: Decodable {
  let error: String?
}

struct CsrfToken: Decodable {
  let token: String
}
